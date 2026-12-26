// Runs a program on the simulated board without a page, in virtual time.
import fs from "node:fs";
import { BoardHost, setByPc } from "../host/board-host.mjs";
import { Lab } from "../host/net/lab.mjs";
import initBoard, { Board } from "../crates/board/pkg/simupico_board.js";

export { Board };
export const { default: createSimupico } = await import(`../port/${process.env.SIMUPICO_BUILD ?? "build"}/simupico.mjs`);
await initBoard({ module_or_path: fs.readFileSync(new URL("../crates/board/pkg/simupico_board_bg.wasm", import.meta.url)) });

const FLASH_BYTES = 0x280000;
/** The day it is on the virtual Internet. */
const WALL = Date.UTC(2026, 5, 1, 3) / 1000;
const PROMPT = "\r\n>>> ";

class HeadlessHost extends BoardHost {
    constructor(board, files, lab, limitNs, script) {
        super(board, files, lab.net);
        this.lab = lab;
        this.limitNs = limitNs;
        this.script = [...script].sort((a, b) => a.at - b.at);
        this.out = "";
        this.leds = [];
        this.decoder = new TextDecoder();
        this.done = new Promise((resolve) => (this.finish = resolve));
    }
    onLed(now, on) {
        this.leds.push([now / 1e6, on]);
    }
    stdout(bytes) {
        this.out += this.decoder.decode(bytes, { stream: true });
        // Back at the prompt: the program has ended.
        if (this.out.endsWith(PROMPT)) {
            this.finish("prompt");
        }
    }
    yield(now) {
        this.net.next(now);
        while (this.script.length && this.script[0].at * 1e6 <= now) {
            this.reach(now);
            this.script.shift().do(this);
            this.poke();
        }
        if (now >= this.limitNs) {
            this.finish("time");
            return new Promise(() => {});
        }
        return Math.min(this.limitNs, (this.script[0]?.at ?? Infinity) * 1e6);
    }
    reboot(cause) {
        this.finish(`reboot ${cause}`);
    }
}

const bytes = (data) => (typeof data === "string" ? new TextEncoder().encode(data) : data);

/**
 * `wires` are pairs like ["mcu.GP15", "r1.1"], `parts` maps ids to
 * [kind, properties], `program` runs once, `script` holds things to do at a time in ms.
 * `drawn` is a whole circuit in their place: what `setCircuit` takes.
 * `lab` is the network around the board (`host.lab` in a script).
 * `flash` is the file system an earlier run left (its result's `flash()`).
 */
export async function run(files, { seconds = 5, parts = {}, wires = [], script = [], program = "main.py", drawn, flash, lab = new Lab({ wall: WALL }) } = {}) {
    const board = new Board();
    const pin = (s) => ({ part: s.slice(0, s.indexOf(".")), pin: s.slice(s.indexOf(".") + 1) });
    const circuit = {
        parts: [
            { id: "mcu", kind: "pico-2-w", props: {} },
            ...Object.entries(parts).map(([id, [kind, props = {}]]) => ({ id, kind, props })),
        ],
        wires: wires.map(([a, b]) => ({ a: pin(a), b: pin(b) })),
    };
    if (drawn) board.setCircuit(...drawn);
    else board.setCircuit(JSON.stringify(circuit), "{}", "{}");
    const list = Object.entries(files).map(([path, data]) => ({ path, data: bytes(data) }));
    lab.net.powerOn();
    const host = new HeadlessHost(board, list, lab, seconds * 1e9, script);
    host.module = await createSimupico({ host });
    const at = host.module._sim_flash_fs();
    if (flash) host.module.HEAPU8.set(flash, at);
    const started = performance.now();
    let failure;
    host.module
        .ccall("sim_main", null, ["number", "number", "string", "number"], [1, 12345, program, drawn && setByPc(drawn[0]) ? WALL : 0], { async: true })
        .catch((e) => {
            failure = e;
            host.finish("crash");
        });
    const end = await host.done;
    return { end, out: host.out, host, board, failure, wallMs: performance.now() - started, flash: () => host.module.HEAPU8.slice(at, at + FLASH_BYTES) };
}
