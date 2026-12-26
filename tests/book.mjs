// Runs every textbook program on a board with no parts connected and compares how each one
// ends with book/status.json. It does not check that the printed values are right.
//   node tests/book.mjs [filter]    compare
//   node tests/book.mjs --update    write the new results
import { spawn } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const SELF = fileURLToPath(import.meta.url);
const BOOK = fileURLToPath(new URL("../book", import.meta.url));
const MPY_LIB = fileURLToPath(new URL("../port/upstream/lib/micropython-lib/micropython", import.meta.url));
const DRIVERS = `${MPY_LIB}/drivers`;
const OWN = fileURLToPath(new URL("../web/board", import.meta.url));
const STATUS = path.join(BOOK, "status.json");
const SECONDS = 4;
const HOST_LIMIT_MS = 60_000;

const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

/** The files a reader has on the board: the book's lib, the mip drivers, the program's folder, and its chapter's app library. */
function boardFiles(program) {
    const files = {
        "/lib/ssd1306.py": fs.readFileSync(`${DRIVERS}/display/ssd1306/ssd1306.py`),
        "/lib/sh1106.py": fs.readFileSync(new URL("../drivers/sh1106.py", import.meta.url)),
        "/lib/sdcard.py": fs.readFileSync(`${DRIVERS}/storage/sdcard/sdcard.py`),
        "/lib/umqtt/simple.py": fs.readFileSync(`${MPY_LIB}/umqtt.simple/umqtt/simple.py`),
        "/secrets.py": fs.readFileSync(`${OWN}/secrets.py`),
        "/secrets.json": fs.readFileSync(`${OWN}/secrets.json`),
    };
    const folder = path.dirname(program);
    const apps = fs.readdirSync(folder).map((name) => `${folder}/${name}/lib`);
    for (const [root, at] of [[`${BOOK}/lib`, "/lib/"], ...apps.filter(fs.existsSync).map((lib) => [lib, "/lib/"]), [folder, "/"]]) {
        for (const f of walk(root)) {
            files[(at + path.relative(root, f)).replace("secrets.example.json", "secrets.json")] = fs.readFileSync(f);
        }
    }
    files["/main.py"] = fs.readFileSync(program);
    return files;
}

function summary({ end, out, failure }) {
    if (failure) {
        return `crash: ${String(failure).slice(0, 80)}`;
    }
    const body = out.split("MicroPython v1.")[0];
    const errors = body.includes("Traceback") ? body.match(/^\w*(?:Error|Exception)\b.*$/gm) : null;
    if (errors) {
        return errors.at(-1).trim().slice(0, 100);
    }
    return { prompt: "ok", time: "ok, still running" }[end] ?? end;
}

function runChild(program) {
    return new Promise((resolve) => {
        const child = spawn(process.execPath, [SELF, "--one", program], { stdio: ["ignore", "pipe", "inherit"] });
        let text = "";
        let late = false;
        const timer = setTimeout(() => ((late = true), child.kill("SIGKILL")), HOST_LIMIT_MS);
        child.stdout.on("data", (d) => (text += d));
        child.on("close", (code) => {
            clearTimeout(timer);
            const result = text.split("\u0001").at(-1);
            resolve(late ? "host timeout" : code === 0 && result ? result : `host exit ${code}`);
        });
    });
}

const arg = process.argv[2] ?? "";
if (arg === "--one") {
    const { run } = await import("./headless.mjs");
    const result = summary(await run(boardFiles(process.argv[3]), { seconds: SECONDS }));
    process.stdout.write(`\u0001${result}`, () => process.exit(0));
} else {
    const update = arg === "--update";
    const filter = update ? "" : arg;
    const programs = walk(`${BOOK}/examples`)
        .filter((f) => f.endsWith(".py") && !f.includes("_app/lib/") && f.includes(filter))
        .sort();
    const results = {};
    let next = 0;
    const worker = async () => {
        while (next < programs.length) {
            const f = programs[next++];
            results[path.relative(`${BOOK}/examples`, f)] = await runChild(f);
        }
    };
    await Promise.all(Array.from({ length: Number(process.env.JOBS) || os.availableParallelism() }, worker));
    const sorted = Object.fromEntries(Object.entries(results).sort(([a], [b]) => (a < b ? -1 : 1)));
    const ok = Object.values(sorted).filter((r) => r.startsWith("ok")).length;
    console.log(`${ok} of ${programs.length} programs run without an error`);
    if (update) {
        fs.writeFileSync(STATUS, `${JSON.stringify(sorted, null, 1)}\n`);
    } else {
        const known = JSON.parse(fs.readFileSync(STATUS, "utf8"));
        const changed = Object.entries(sorted).filter(([f, r]) => known[f] !== r);
        for (const [f, r] of changed) {
            console.log(`${f}\n  was: ${known[f]}\n  now: ${r}`);
        }
        process.exitCode = changed.length ? 1 : 0;
    }
}
