// Prepares what the page reads of the textbook: public/book/index.json (chapters and
// programs), lib.json (the board's /lib) and a copy of the examples.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const BOOK = root("book");
const OUT = fileURLToPath(new URL("../public/book", import.meta.url));
const DRIVERS = root("port/upstream/lib/micropython-lib/micropython/drivers");

const walk = (dir) =>
    fs.readdirSync(dir, { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? walk(`${dir}/${e.name}`) : [`${dir}/${e.name}`]));

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// The library, as a reader has it on the board, with the drivers the book installs with mip.
const lib = {};
for (const f of walk(`${BOOK}/lib`)) {
    lib[path.relative(BOOK, f)] = fs.readFileSync(f, "utf8");
}
lib["lib/sh1106.py"] = fs.readFileSync(root("drivers/sh1106.py"), "utf8");
lib["lib/ssd1306.py"] = fs.readFileSync(`${DRIVERS}/display/ssd1306/ssd1306.py`, "utf8");
lib["lib/sdcard.py"] = fs.readFileSync(`${DRIVERS}/storage/sdcard/sdcard.py`, "utf8");
fs.writeFileSync(`${OUT}/lib.json`, JSON.stringify(lib));
fs.copyFileSync(`${BOOK}/LICENSE`, `${OUT}/LICENSE.txt`);

const status = JSON.parse(fs.readFileSync(`${BOOK}/status.json`, "utf8"));

/** Why a program cannot run here yet, from how it ended without parts (`book/status.json`). */
function missing(result) {
    if (/no module named '(network|socket|requests|ntptime|mip|webrepl|ssl)'/.test(result)) return "wifi";
    if (/no module named 'bluetooth'/.test(result)) return "ble";
    if (/'(asm_pio|DMA)'/.test(result)) return "pio";
    if (/no module named '_thread'/.test(result)) return "thread";
    if (/invalid micropython decorator/.test(result)) return "viper";
    return undefined;
}

const FONTS = "ch14_display_hangul/fonts";
const TEXT = /\.(py|json|csv|html|txt)$/;
const board = (p) => p.replace("secrets.example.json", "secrets.json");
const chapters = [];
for (const dir of fs.readdirSync(`${BOOK}/examples`).sort()) {
    const base = `${BOOK}/examples/${dir}`;
    const files = walk(base).map((f) => path.relative(base, f)).sort();
    const isProgram = (f) => /^ch\d\d_\w+\.py$/.test(f);
    // What comes along with any program of the chapter: everything that is not a program itself.
    const shared = files.filter((f) => !isProgram(f) && !/_app\//.test(f));
    const appLib = files.filter((f) => /_app\/lib\//.test(f)).map((f) => [f, f.slice(f.indexOf("/") + 1)]);
    const programs = files.filter(isProgram).map((f) => ({
        entry: f,
        files: [[f, f], ...shared.map((g) => [g, board(g)]), ...appLib],
        needs: missing(status[`${dir}/${f}`] ?? ""),
    }));
    for (const app of new Set(files.filter((f) => /_app\//.test(f)).map((f) => f.split("/")[0]))) {
        const main = files.includes(`${app}/main.py`) ? "main.py" : "app.py";
        if (!files.includes(`${app}/${main}`)) continue;
        programs.push({
            entry: main,
            app,
            files: files.filter((f) => f.startsWith(`${app}/`)).map((f) => [f, board(f.slice(app.length + 1))]),
            needs: missing(status[`${dir}/${app}/${main}`] ?? ""),
        });
    }
    for (const p of programs) {
        const [from] = p.files.find(([, to]) => to === p.entry);
        const lines = fs.readFileSync(`${base}/${from}`, "utf8").split("\n", 2).map((l) => l.replace(/^#\s*/, ""));
        p.title = / — (.*)$/.exec(lines[0])?.[1] ?? (/^\w+\.py$/.test(lines[0]) ? lines[1] : lines[0]).slice(0, 80);
        p.text = p.files.filter(([f]) => TEXT.test(f) && !/OFL/.test(f) && fs.statSync(`${base}/${f}`).size < 40_000);
        p.data = p.files.filter((f) => !p.text.includes(f) && !/\.txt$/.test(f[0])).map(([f, to]) => [`${dir}/${f}`, to]);
        // The fonts made in chapter 14 are on the reader's board from then on.
        const source = p.text.map(([f]) => fs.readFileSync(`${base}/${f}`, "utf8")).join("\n");
        for (const font of fs.readdirSync(`${BOOK}/examples/${FONTS}`)) {
            const to = `fonts/${font}`;
            if (/\.(hgf|bin)$/.test(font) && source.includes(to) && !p.data.some((d) => d[1] === to)) p.data.push([`${FONTS}/${font}`, to]);
        }
        delete p.files;
    }
    chapters.push({ id: dir.slice(0, 4), dir, programs });
    fs.cpSync(base, `${OUT}/examples/${dir}`, { recursive: true });
}
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify(chapters));
console.log(`${chapters.length} chapters, ${chapters.reduce((n, c) => n + c.programs.length, 0)} programs`);
