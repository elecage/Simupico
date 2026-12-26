// Runs the programs of the chapters that have a circuit, each on its circuit,
// and lists how those end that stop within the time given.
// usage: node test/programs.mjs [ch14 …]   (after `node scripts/book.mjs`)
import fs from "node:fs";
import { Worker, isMainThread, parentPort, workerData } from "node:worker_threads";
import { load } from "./load.ts";

const OUT = new URL("../public/book/", import.meta.url);
const SECONDS = 6;
/** How these end is known: they fail on purpose, or need a part or a file that is not there yet. */
const KNOWN = {
    "ch14_font_compare.py": "the reader's own nanum16.hgf",
    "ch14_pbm.py": "a picture the reader makes",
    "ch14_sh1106.py": "SH1106 display",
    "ch14_writer.py": "the reader installs writer.py",
    "ch16_ir_steps.py": "MLX90614 sensor",
    "ch23_config_naive.py": "on purpose",
    "ch23_crash.py": "on purpose",
    "ch23_log_demo.py": "logs an exception",
};
const read = (f) => fs.readFileSync(new URL(f, OUT));

if (isMainThread) {
    const only = process.argv.slice(2);
    const { programCircuit, wired, toCircuit, busCatalog, boardSignals } = await load(`
export { programCircuit, wired } from "/src/book/files.ts";
export { toCircuit } from "/src/editor/model.ts";
export { busCatalog, boardSignals } from "/src/parts/index.ts";`);
    const jobs = JSON.parse(read("index.json"))
        .filter((c) => wired(c.id) && (!only.length || only.includes(c.id)))
        .flatMap((c) => c.programs.filter((p) => !p.needs).map((p) => ({
            name: `${c.id} ${p.entry}`,
            files: [...p.text.map(([f, to]) => [`examples/${c.dir}/${f}`, to]), ...p.data.map(([f, to]) => [`examples/${f}`, to])],
            entry: p.entry,
            drawn: [JSON.stringify(toCircuit(programCircuit(c, p))), JSON.stringify(busCatalog()), JSON.stringify(boardSignals())],
        })));
    let next = 0;
    let bad = 0;
    await Promise.all(Array.from({ length: Number(process.env.JOBS ?? 4) }, () => new Promise((resolve) => {
        const w = new Worker(new URL(import.meta.url), { workerData: {} });
        const give = () => (next < jobs.length ? w.postMessage(jobs[next++]) : (w.terminate(), resolve()));
        w.on("message", (m) => {
            if (m !== "ready") {
                const known = KNOWN[m.name.split(" ")[1]];
                if (m.problem && known) m.problem = `(${known}) ${m.problem}`;
                else if (m.problem) bad++;
                if (m.problem || m.warnings.length) console.log(`${m.name}: ${m.problem ?? "runs"} ${m.warnings.join("; ")}`);
            }
            give();
        });
        w.on("error", (e) => (console.log(e), resolve()));
    })));
    console.log(`${jobs.length - bad} of ${jobs.length} programs behave as expected on their circuits`);
    process.exitCode = bad ? 1 : 0;
} else {
    const { run } = await import("../../tests/headless.mjs");
    const lib = Object.fromEntries(Object.entries(JSON.parse(read("lib.json"))).map(([f, s]) => [`/${f}`, s]));
    parentPort.on("message", async ({ name, files, entry, drawn }) => {
        const r = await run({ ...lib, ...Object.fromEntries(files.map(([f, to]) => [`/${to}`, read(f)])) }, { seconds: SECONDS, program: entry, drawn });
        const error = /^(\w*(Error|Exception)\b.*)$/m.exec(r.out.slice(Math.max(0, r.out.lastIndexOf("Traceback"))));
        const at = [...r.out.matchAll(/File "([^"]+)", line (\d+)/g)].at(-1);
        parentPort.postMessage({
            name,
            warnings: JSON.parse(r.board.warnings()),
            problem: r.failure ? `crash ${r.failure}` : r.out.includes("Traceback") ? `${error?.[1].trim()} (${at?.[1]}:${at?.[2]})` : undefined,
        });
    });
    parentPort.postMessage("ready");
}
