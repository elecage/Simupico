// node video/listen.mjs <script> [...]: checks how the voice reads a script.
import { spawnSync } from "node:child_process";
import { ENV, OUT, PYTHON } from "./tools.mjs";
import { job, sentences } from "./words.mjs";

const out = OUT;
const jobs = [];
for (const n of process.argv.slice(2))
  for (const x of (await import(`./scripts/${n}.mjs`)).default.steps)
    for (const s of x.say ? sentences(x.say) : []) jobs.push(job(out, s));
const r = spawnSync(PYTHON, [new URL("listen.py", import.meta.url).pathname], { env: ENV, input: JSON.stringify(jobs), stdio: ["pipe", "inherit", "ignore"] });
if (r.status !== 0) throw new Error("listen.py failed: has video/setup.sh been run?");
