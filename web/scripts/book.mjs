// Prepares what the page reads of the textbook: public/book/index.json (chapters and
// programs), lib.json (the board's /lib) and a copy of the examples.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = (p) => fileURLToPath(new URL(`../../${p}`, import.meta.url));
const BOOK = root("book");
const OUT = fileURLToPath(new URL("../public/book", import.meta.url));
const MPY_LIB = root("port/upstream/lib/micropython-lib/micropython");
const DRIVERS = `${MPY_LIB}/drivers`;
/** Files every reader writes for themselves, made to fit the virtual router. */
const OWN = fileURLToPath(new URL("../board", import.meta.url));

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
lib["lib/umqtt/simple.py"] = fs.readFileSync(`${MPY_LIB}/umqtt.simple/umqtt/simple.py`, "utf8");
fs.writeFileSync(`${OUT}/lib.json`, JSON.stringify(lib));
// What mip finds on the virtual Internet: package, path in /lib, source.
const packages = {
    "umqtt.simple": { "umqtt/simple.py": lib["lib/umqtt/simple.py"] },
    "umqtt.robust": { "umqtt/robust.py": fs.readFileSync(`${MPY_LIB}/umqtt.robust/umqtt/robust.py`, "utf8") },
    ssd1306: { "ssd1306.py": lib["lib/ssd1306.py"] },
    sdcard: { "sdcard.py": lib["lib/sdcard.py"] },
};
fs.writeFileSync(`${OUT}/packages.json`, JSON.stringify(packages));
fs.cpSync(OWN, `${OUT}/examples/own`, { recursive: true });
fs.copyFileSync(`${BOOK}/LICENSE`, `${OUT}/LICENSE.txt`);
writeLicenses();

/** What the page is made of, with the notices that have to travel with it. */
function writeLicenses() {
    const UP = root("port/upstream");
    const comment = (f) => fs.readFileSync(`${UP}/lib/${f}`, "utf8").match(/\/\*[\s\S]*?\*\//g).find((c) => /copyright/i.test(c)).replace(/^\/?\s?\*+\/?[ ]?/gm, "");
    const lwip = fs.readFileSync(`${UP}/lib/lwip/COPYING`, "utf8");
    const parts = [
        ["Simupico (https://github.com/elecage/Simupico)", fs.readFileSync(root("LICENSE"), "utf8")],
        ["Programs of the textbook (its Hangul fonts: SIL OFL 1.1, see book/examples/ch14_display_hangul/fonts/)", fs.readFileSync(`${BOOK}/LICENSE`, "utf8")],
        ["MicroPython (https://github.com/micropython/micropython)", fs.readFileSync(`${UP}/LICENSE`, "utf8")],
        ["micropython-lib (https://github.com/micropython/micropython-lib)", fs.readFileSync(`${UP}/lib/micropython-lib/LICENSE`, "utf8")],
        ["lwIP", lwip],
        // Its files carry the names; the text is the same three clauses as lwIP's.
        ["littlefs (BSD-3-Clause, the text of lwIP above)", comment("littlefs/lfs2.c")],
        ["FatFs", fs.readFileSync(`${UP}/lib/oofatfs/ff.c`, "utf8").match(/\/\*-[\s\S]*?\*\//)[0]],
        ["uzlib", comment("uzlib/tinflate.c")],
    ];
    // The npm packages in the page: the dependencies and what they depend on.
    const modules = fileURLToPath(new URL("../node_modules", import.meta.url));
    const read = (dir) => JSON.parse(fs.readFileSync(`${dir}/package.json`, "utf8"));
    const names = new Set(), todo = Object.keys(read(fileURLToPath(new URL("..", import.meta.url))).dependencies);
    while (todo.length) {
        const n = todo.pop();
        if (names.has(n)) continue;
        names.add(n);
        todo.push(...Object.keys(read(`${modules}/${n}`).dependencies ?? {}));
    }
    for (const n of [...names].sort()) {
        const file = fs.readdirSync(`${modules}/${n}`).find((f) => /^licen[cs]e/i.test(f));
        if (!file) throw new Error(`no licence text in ${n}`);
        parts.push([n, fs.readFileSync(`${modules}/${n}/${file}`, "utf8")]);
    }
    fs.writeFileSync(`${OUT}/licenses.txt`, parts.map(([name, text]) => `${"=".repeat(72)}\n${name}\n${"=".repeat(72)}\n\n${text.trim()}\n`).join("\n"));
}

const status = JSON.parse(fs.readFileSync(`${BOOK}/status.json`, "utf8"));

/** Why a program cannot run here yet, from how it ended without parts (`book/status.json`). */
function missing(result) {
    // Chapter 39 looks for faults in chapter 38's modules, which hold viper code.
    if (/invalid micropython decorator|no module named 'signal_data'/.test(result)) return "viper";
    return undefined;
}

const FONTS = "ch14_display_hangul/fonts";
const TEXT = /\.(py|json|csv|html|txt|der)$/;
/** A program's file: in its chapter's folder, or one of the reader's own. */
const source = (base, f) => (f.startsWith("../own/") ? `${OWN}/${f.slice(7)}` : `${base}/${f}`);
const board = (p) => p.replace("secrets.example.json", "secrets.json");
/** The files that make chapter 28's update work: its main.py, and the app of version 0. */
const UPDATE = [["ch28_main.py", "main.py"], ["release/app.py", "app.py"]];
/** The desk's tools, which chapter 46 keeps with its application. */
const DESK = [["agent_app/desk_tools.py", "desk_tools.py"]];
const MORE = { "ch28_main.py": UPDATE.slice(1), "ch28_ota_basic.py": UPDATE, "ch28_ota_update.py": UPDATE, "ch46_llm.py": DESK, "ch46_resources.py": DESK };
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
        files: [[f, f], ...shared.map((g) => [g, board(g)]), ...appLib, ...(MORE[f] ?? [])],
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
        const all = p.files.filter(([f]) => f.endsWith(".py")).map(([f]) => fs.readFileSync(`${base}/${f}`, "utf8")).join("\n");
        if (/from secrets import/.test(all)) p.files.push(["../own/secrets.py", "secrets.py"]);
        if (/load_secrets|import provision/.test(all)) {
            const own = p.files.findIndex(([, to]) => to === "secrets.json");
            if (own < 0) p.files.push(["../own/secrets.json", "secrets.json"]);
            // The broker asks for a name, which one of the book's examples leaves out.
            else if (/mqtt_user/.test(all) && !/"mqtt_user"/.test(fs.readFileSync(`${base}/${p.files[own][0]}`, "utf8"))) p.files[own][0] = "../own/secrets.json";
        }
        // Chapter 46: keys for the virtual services, and the root certificates they are checked with.
        if (/bot_token|anthropic_key/.test(all)) {
            p.files = p.files.filter(([, to]) => to !== "secrets.json");
            p.files.push(["../own/agent_secrets.json", "secrets.json"], ...fs.readdirSync(`${OWN}/certs`).map((f) => [`../own/certs/${f}`, `certs/${f}`]));
        }
        const [from] = p.files.find(([, to]) => to === p.entry);
        const lines = fs.readFileSync(`${base}/${from}`, "utf8").split("\n", 2).map((l) => l.replace(/^#\s*/, ""));
        p.title = / — (.*)$/.exec(lines[0])?.[1] ?? (/^\w+\.py$/.test(lines[0]) ? lines[1] : lines[0]).slice(0, 80);
        p.text = p.files.filter(([f]) => TEXT.test(f) && !/OFL/.test(f) && fs.statSync(source(base, f)).size < 40_000);
        p.data = p.files.filter((f) => !p.text.includes(f) && !/\.txt$/.test(f[0])).map(([f, to]) => [`${dir}/${f}`, to]);
        // The fonts made in chapter 14 are on the reader's board from then on.
        const text = p.text.map(([f]) => fs.readFileSync(source(base, f), "utf8")).join("\n");
        for (const font of fs.readdirSync(`${BOOK}/examples/${FONTS}`)) {
            const to = `fonts/${font}`;
            if (/\.(hgf|bin)$/.test(font) && text.includes(to) && !p.data.some((d) => d[1] === to)) p.data.push([`${FONTS}/${font}`, to]);
        }
        delete p.files;
    }
    chapters.push({ id: dir.slice(0, 4), dir, programs });
    fs.cpSync(base, `${OUT}/examples/${dir}`, { recursive: true });
}
fs.writeFileSync(`${OUT}/index.json`, JSON.stringify(chapters));
console.log(`${chapters.length} chapters, ${chapters.reduce((n, c) => n + c.programs.length, 0)} programs`);
