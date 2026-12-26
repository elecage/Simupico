// node video/produce.mjs [--rehearse|--resume] <script> [...]: from scripts to files to hand over.
// --rehearse stops before the filming, which takes as long as the videos last (two at a time).
// --resume films only what has no video newer than its script, after a take that failed.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { problems } from "./check.mjs";
import { ENV, OUT, PYTHON } from "./tools.mjs";

const here = fileURLToPath(new URL(".", import.meta.url));
const web = path.join(here, "../web");
const rehearse = process.argv.includes("--rehearse");
const names = process.argv.slice(2).filter((a) => !a.startsWith("--"));
if (!names.length) throw new Error("which scripts?");
const wrong = await problems();
if (wrong.length) throw new Error(wrong.join("\n"));
if (!ENV.VOICE || !ENV.EARS) throw new Error("run video/setup.sh first");

const PORT = 4317;
const env = { ...ENV, OUT, PAGE: `http://localhost:${PORT}/` };
const run = (cmd, args, more = {}) => {
  const r = spawnSync(cmd, args, { stdio: "inherit", env: { ...env, ...more.env }, cwd: more.cwd });
  if (r.status !== 0) throw new Error(`${cmd} ${args.join(" ")} failed`);
};
const make = (n, more) => new Promise((done, fail) => {
  const p = spawn("node", [path.join(here, "make.mjs"), n], { stdio: "inherit", env: { ...env, ...more } });
  p.on("exit", (code) => (code ? fail(new Error(`${n} failed (see above; the screen at that step is ${n}.failed.png in ${OUT})`)) : done()));
});
/** Two browsers at a time: more would drop frames. */
const inPairs = async (more, list = names) => {
  for (let i = 0; i < list.length; i += 2) await Promise.all(list.slice(i, i + 2).map((n) => make(n, more)));
};

run("npm", ["run", "--silent", "build"], { cwd: web });
const server = spawn("npx", ["vite", "preview", "--port", String(PORT), "--strictPort"], { cwd: web, stdio: "ignore", detached: true });
try {
  for (let i = 0; ; i++) {
    if (await fetch(env.PAGE).then((r) => r.ok, () => false)) break;
    if (i > 50) throw new Error("the page is not served");
    await new Promise((r) => setTimeout(r, 200));
  }
  await inPairs({ REHEARSE: "1" });
  run("node", [path.join(here, "make.mjs"), ...names], { env: { VOICE_ONLY: "1" } });
  run("node", [path.join(here, "listen.mjs"), ...names], { env: { LIKE: process.env.LIKE ?? "0.75" } });
  if (!rehearse) {
    const time = (f) => fs.statSync(f, { throwIfNoEntry: false })?.mtimeMs ?? 0;
    const filmed = (n) => process.argv.includes("--resume") && time(path.join(OUT, `${n}.mp4`)) > time(path.join(here, "scripts", `${n}.mjs`));
    await inPairs({}, names.filter((n) => !filmed(n)));
    const measured = spawnSync(PYTHON, [path.join(here, "measure.py"), ...names.map((n) => path.join(OUT, n))], { stdio: "inherit", env });
    run("node", [path.join(here, "youtube.mjs"), ...names]);
    const pack = path.join(OUT, "pack");
    fs.rmSync(pack, { recursive: true, force: true });
    fs.mkdirSync(pack);
    for (const n of names) {
      const { title } = (await import(`./scripts/${n}.mjs`)).default;
      const name = `${n === "guide" ? "00" : n.slice(2)}-${title.title.replace(/[^\p{L}\p{N}]+/gu, "-")}`;
      for (const end of ["mp4", "srt", "txt"]) fs.copyFileSync(path.join(OUT, `${n}.${end}`), path.join(pack, `${name}.${end}`));
      // Up to 36 pictures of the video on one sheet, to look over.
      const last = fs.readFileSync(path.join(OUT, `${n}.srt`), "utf8").match(/--> (\d+):(\d+):(\d+)/g).at(-1).match(/\d+/g).map(Number);
      const every = Math.ceil((last[0] * 3600 + last[1] * 60 + last[2] + 3) / 36);
      run("ffmpeg", ["-y", "-loglevel", "error", "-i", path.join(OUT, `${n}.mp4`), "-vf", `fps=1/${every},scale=480:-1,tile=6x6`, "-frames:v", "1", path.join(OUT, `${n}.sheet.jpg`)]);
    }
    fs.copyFileSync(path.join(OUT, "playlist.txt"), path.join(pack, "재생목록.txt"));
    console.log(`${pack}\n${names.map((n) => path.join(OUT, `${n}.sheet.jpg`)).join("\n")}`);
    if (measured.status !== 0) throw new Error("a video is not in time");
  }
} finally {
  process.kill(-server.pid);
}
