// node video/listen.mjs <script> [...]: checks how the voice reads a script.
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import path from "node:path";
import { read, sentences } from "./words.mjs";

const out = path.resolve(process.env.OUT ?? "video/out");
const jobs = [];
for (const n of process.argv.slice(2))
  for (const x of (await import(`./scripts/${n}.mjs`)).default.steps)
    for (const s of x.say ? sentences(x.say) : []) jobs.push({ text: read(s), file: path.join(out, "voice", `${createHash("sha1").update(read(s)).digest("hex").slice(0, 16)}.wav`) });
spawnSync(process.env.PYTHON ?? "python3", [new URL("listen.py", import.meta.url).pathname], { input: JSON.stringify(jobs), stdio: ["pipe", "inherit", "ignore"] });
