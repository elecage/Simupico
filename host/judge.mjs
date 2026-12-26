// Runs a program on a board of its own, faster than real time, while a script
// presses buttons and turns knobs, and records what the parts did. The page's
// exercises and their tests both use it; what is right is decided elsewhere.
import { BoardHost, setByPc } from "./board-host.mjs";

/** How often the parts are looked at (ms). */
export const STEP_MS = 10;
const MAX_OUT = 200_000;

class Judge extends BoardHost {
    constructor(board, files, net, { circuit, catalog, signals, seconds, script }) {
        super(board, files, net);
        this.circuit = JSON.parse(circuit);
        this.apply = () => board.setCircuit(JSON.stringify(this.circuit), catalog, signals);
        this.limit = seconds * 1e3;
        this.todo = script.map((s) => ({ ...s }));
        this.next = STEP_MS;
        this.record = { step: STEP_MS, lit: {}, tone: {}, out: [], pressed: [], end: "time" };
        this.length = 0;
        this.decoder = new TextDecoder();
        this.done = new Promise((resolve) => (this.finish = resolve));
    }

    stdout(bytes) {
        const text = this.decoder.decode(bytes, { stream: true });
        this.length += text.length;
        if (this.length < MAX_OUT) this.record.out.push([this.now / 1e6, text]);
    }

    #look(now) {
        for (const p of JSON.parse(this.board.frame(now, STEP_MS / 1e3))) {
            if (p.brightness) (this.record.lit[p.id] ??= []).push(Math.max(...p.brightness));
            if (p.on !== undefined) (this.record.tone[p.id] ??= []).push(p.on > 0 ? (p.freq ?? 0) : 0);
        }
    }

    /** One line of the script: `{at, press, for}`, `{at, set}` or `{lit, after, press, for}`. */
    #act(s, ms) {
        if (s.press) {
            this.board.press(s.press, true);
            this.record.pressed.push(ms);
            if (s.for) this.todo.push({ at: ms + s.for, release: s.press });
        } else if (s.release) this.board.press(s.release, false);
        else {
            const [part, prop, value] = s.set;
            const p = this.circuit.parts.find((q) => q.id === part);
            if (p) p.props = { ...p.props, [prop]: value };
            this.apply();
        }
    }

    yield(now) {
        this.net.next(now);
        const ms = now / 1e6;
        if (ms >= this.next) {
            this.reach(now);
            this.#look(now);
            this.next += STEP_MS;
            for (const s of this.todo) {
                // Something to do when a LED comes on.
                if (s.at === undefined && this.record.lit[s.lit]?.at(-1) > 0.02) s.at = ms + s.after;
            }
            const due = this.todo.filter((s) => s.at <= ms);
            this.todo = this.todo.filter((s) => !(s.at <= ms));
            for (const s of due) this.#act(s, ms);
            this.poke();
        }
        if (ms >= this.limit) {
            this.finish();
            return new Promise(() => {});
        }
        return this.next * 1e6;
    }

    reboot() {
        this.record.end = "reboot";
        this.finish();
    }
}

/**
 * `create` makes the MicroPython module, `net` is the network around the board;
 * the rest is `{files, program, circuit, catalog, signals, seconds, script}`.
 */
export async function judge(create, board, net, { files, program, clock = 0, ...task }) {
    board.setCircuit(task.circuit, task.catalog, task.signals);
    net.powerOn();
    const host = new Judge(board, files, net, task);
    host.module = await create({ host });
    await new Promise((resolve, reject) => {
        host.done.then(resolve);
        host.module.ccall("sim_main", null, ["number", "number", "string", "number"], [1, 12345, program, setByPc(task.circuit) ? clock : 0], { async: true }).catch(reject);
    });
    return host.record;
}
