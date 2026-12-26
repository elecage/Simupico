// node video/listen.mjs <script> [...]: checks how the voice reads a script.
import { spawnSync } from "node:child_process";
import path from "node:path";
import { job, sentences } from "./words.mjs";

const out = path.resolve(process.env.OUT ?? "video/out");
const jobs = [];
for (const n of process.argv.slice(2))
  for (const x of (await import(`./scripts/${n}.mjs`)).default.steps)
    for (const s of x.say ? sentences(x.say) : []) jobs.push(job(out, s));
spawnSync(process.env.PYTHON ?? "python3", [new URL("listen.py", import.meta.url).pathname], { input: JSON.stringify(jobs), stdio: ["pipe", "inherit", "ignore"] });
