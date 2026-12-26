// node video/make.mjs <script> [...]: reads the script aloud, plays it on the
// built page, and writes <out>/<script>.mp4 and .srt. See README.md.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
import { FAST, film, Studio, WINDOW } from "./studio.mjs";
import { job, sentences, shown, unread } from "./words.mjs";

const { chromium } = createRequire(new URL("../web/package.json", import.meta.url))("@playwright/test");
const out = path.resolve(process.env.OUT ?? "video/out");
const url = process.env.PAGE ?? "http://localhost:4173/";
const RATE = 44100;
/** Silence (ms): between two sentences; after something was done, to look at it; in the middle of a sentence; before a new part. */
const PAUSE = { talk: 1000, look: 1300, on: 400, part: 900 };
const run = (cmd, args) => {
  const r = spawnSync(cmd, args, { encoding: "utf8" });
  if (r.status !== 0) throw new Error(`${cmd}: ${r.stderr}`);
};
/** Samples of a WAV written by voice.py (its header is 44 bytes). */
const samples = (file) => {
  const b = fs.readFileSync(file).subarray(44);
  return new Int16Array(b.buffer.slice(b.byteOffset, b.byteOffset + b.length));
};

const names = process.argv.slice(2);
const scripts = await Promise.all(names.map(async (n) => [n, (await import(`./scripts/${n}.mjs`)).default]));
const all = [...new Set(scripts.flatMap(([, s]) => s.steps.flatMap((x) => (x.say ? sentences(x.say) : []))))];
for (const s of all) if (unread(s).length) throw new Error(`how is this read? ${unread(s)}: ${s}`);
fs.mkdirSync(path.join(out, "voice"), { recursive: true });
const jobs = all.map((s) => job(out, s)).filter((j) => !fs.existsSync(j.file));
// One reader does not make good use of more than one core: several share the work.
if (!FAST) {
  const readers = [0, 1, 2, 3].map((i) => jobs.filter((_, k) => k % 4 === i)).filter((list) => list.length);
  await Promise.all(readers.map((list) => new Promise((done, fail) => {
    const p = spawn(process.env.PYTHON ?? "python3", [new URL("voice.py", import.meta.url).pathname], { stdio: ["pipe", "ignore", "inherit"] });
    p.on("exit", (code) => (code ? fail(new Error("voice.py failed")) : done()));
    p.stdin.end(JSON.stringify(list));
  })));
}

if (process.env.VOICE_ONLY) process.exit();

for (const [name, script] of scripts) {
  const browser = await chromium.launch({ executablePath: process.env.CHROMIUM, args: WINDOW });
  const dir = path.join(out, `${name}.frames`);
  fs.rmSync(dir, { recursive: true, force: true });
  try {
    const v = await Studio.open(browser, url, script.parts);
    if (script.title) await v.full(script.title);
    const end = FAST ? null : await film(v.page, dir);
    const said = [];
    await v.wait(600);
    const t0 = Date.now();
    for (const [i, x] of script.steps.entries()) {
      if (i && x.step !== undefined) await v.wait(PAUSE.part);
      if (x.full !== undefined) await v.full(x.full);
      if (x.step !== undefined) await v.step(x.step);
      if (x.card !== undefined) await v.card(x.card);
      const speak = async () => {
        for (const s of x.say ? sentences(x.say) : []) {
          if (FAST) {
            await v.caption(shown(s));
            continue;
          }
          const pcm = samples(job(out, s).file);
          await v.caption(shown(s));
          said.push({ at: Date.now(), ms: (pcm.length / RATE) * 1000, text: shown(s), pcm });
          await v.wait((pcm.length / RATE) * 1000);
          if (!x.do) await v.wait(PAUSE.talk);
        }
      };
      try {
        await Promise.all([speak(), x.do ? v.wait(x.after ?? 0).then(() => x.do(v)) : null]);
        if (x.do) await v.wait(/[.?!]$/.test(x.say ?? "") ? PAUSE.look : PAUSE.on);
      } catch (e) {
        await v.page.screenshot({ path: path.join(out, `${name}.failed.png`) });
        throw new Error(`${name}, step ${i} (${(x.say ?? "").slice(0, 40)}): ${e.message}`, { cause: e });
      }
      if (x.rest) await v.wait(x.rest);
    }
    if (FAST) {
      console.log(`${name}: rehearsed in ${((Date.now() - t0) / 1000).toFixed(0)} s`);
      continue;
    }
    await v.wait(1200);
    const t1 = Date.now();
    const frames = await end();

    // The first frame shown is the last one from before the start.
    const first = Math.max(0, frames.findLastIndex((f) => f.at <= t0));
    const list = frames.slice(first).map((f, i, a) => `file '${f.file}'\nduration ${(((a[i + 1]?.at ?? t1) - Math.max(t0, f.at)) / 1000).toFixed(4)}`);
    fs.writeFileSync(path.join(dir, "list.txt"), `${list.join("\n")}\nfile '${frames.at(-1).file}'\n`);
    const track = new Int16Array(Math.ceil(((t1 - t0) / 1000) * RATE));
    for (const s of said) track.set(s.pcm.subarray(0, track.length - Math.round(((s.at - t0) / 1000) * RATE)), Math.round(((s.at - t0) / 1000) * RATE));
    fs.writeFileSync(path.join(dir, "voice.raw"), Buffer.from(track.buffer));
    const clock = (ms) => new Date(ms).toISOString().slice(11, 23).replace(".", ",");
    fs.writeFileSync(path.join(out, `${name}.srt`), said.map((s, i) => `${i + 1}\n${clock(s.at - t0)} --> ${clock(s.at - t0 + s.ms + 150)}\n${s.text}\n`).join("\n"));
    run("ffmpeg", ["-y", "-loglevel", "error", "-f", "concat", "-safe", "0", "-i", path.join(dir, "list.txt"), "-f", "s16le", "-ar", String(RATE), "-ac", "1", "-i", path.join(dir, "voice.raw"),
      "-vf", "scale=1920:1080,fps=30,format=yuv420p", "-c:v", "libx264", "-preset", "veryfast", "-crf", "21", "-c:a", "aac", "-b:a", "128k", "-af", "loudnorm=I=-16:TP=-1.5", "-ar", "48000", "-movflags", "+faststart", "-t", String((t1 - t0) / 1000), path.join(out, `${name}.mp4`)]);
    fs.rmSync(dir, { recursive: true });
    console.log(`${name}: ${((t1 - t0) / 1000).toFixed(0)} s, ${frames.length} frames, ${(fs.statSync(path.join(out, `${name}.mp4`)).size / 1e6).toFixed(1)} MB`);
  } finally {
    await browser.close();
  }
}
