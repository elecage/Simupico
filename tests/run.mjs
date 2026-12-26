// Runs one MicroPython file on a bare simulated board and prints its output.
// usage: node tests/run.mjs program.py [--seconds 5]
import fs from "node:fs";
import { run } from "./headless.mjs";

const args = process.argv.slice(2);
const at = args.indexOf("--seconds");
const seconds = at < 0 ? 5 : Number(args.splice(at, 2)[1]);
if (args.length !== 1) {
    console.error("usage: node tests/run.mjs program.py [--seconds 5]");
    process.exit(2);
}
const { out, end, failure } = await run({ "/main.py": fs.readFileSync(args[0]) }, { seconds });
process.stdout.write(out);
console.error(`\n[${end}]`, failure ?? "");
process.exit(failure ? 1 : 0);
