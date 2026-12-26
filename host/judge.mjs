// Runs a program on a board of its own, faster than real time, while a script
// presses buttons and turns knobs, and records what the parts did. The page's
// exercises and their tests both use it; what is right is decided elsewhere.
import { BoardHost, setByPc } from "./board-host.mjs";

/** How often the parts are looked at (ms). */
export const STEP_MS = 10;
const MAX_OUT = 200_000;
const FLASH_BYTES = 0x280000;
const POWER_ON = 1;

/** What the parts did, over every start of the board: times go on through a restart. */
class Log {
    constructor(parts) {
        this.record = { step: STEP_MS, parts, lit: {}, tone: {}, turn: {}, lost: {}, screen: {}, pixels: {}, clock: {}, out: [], pressed: [], starts: [], end: "time" };
        this.steps = 0;
        this.length = 0;
        this.last = {};
    }

    /** One value for each step; a part that shows its first later had none before. */
    #track(of, id, value) {
        const v = (of[id] ??= []);
        while (v.length < this.steps) v.push(0);
        v.push(value);
    }

    /** Something that changes now and then: `[ms, value]` at each change. */
    #change(of, id, ms, value) {
        const key = JSON.stringify(value);
        const list = (of[id] ??= []);
        if (list.length && list.key === key) return;
        list.key = key;
        list.push([ms, value]);
    }

    look(parts, ms) {
        const { lit, tone, turn, lost, screen, pixels, clock } = this.record;
        for (const p of parts) {
            if (p.brightness) this.#track(lit, p.id, Math.max(...p.brightness));
            if (p.on !== undefined) this.#track(tone, p.id, p.on > 0 ? (p.freq ?? 0) : 0);
            if (p.angle !== undefined) this.#track(turn, p.id, p.angle);
            if (p.motor?.lost !== undefined) lost[p.id] = p.motor.lost;
            if (p.screen) this.#change(screen, p.id, ms, p.screen);
            if (p.leds) this.#change(pixels, p.id, ms, p.leds);
            if (p.text) this.#change(clock, p.id, ms, p.text);
        }
        this.steps++;
    }

    /** The board was off or asleep: lights and sounds were off, motors stood. */
    rest(ms) {
        for (let n = Math.round(ms / STEP_MS); n > 0; n--) {
            for (const id of Object.keys(this.record.lit)) this.#track(this.record.lit, id, 0);
            for (const id of Object.keys(this.record.tone)) this.#track(this.record.tone, id, 0);
            for (const [id, v] of Object.entries(this.record.turn)) this.#track(this.record.turn, id, v.at(-1));
            this.steps++;
        }
    }
}

class Judge extends BoardHost {
    /** `from`: when the board started (ms of the recording). */
    constructor(board, files, net, task, log, from) {
        super(board, files, net);
        this.task = task;
        this.log = log;
        this.from = from;
        this.next = STEP_MS;
        this.decoder = new TextDecoder();
        this.done = new Promise((resolve) => (this.finish = resolve));
        this.dead = false;
    }

    stdout(bytes) {
        const text = this.decoder.decode(bytes, { stream: true });
        this.log.length += text.length;
        if (this.log.length < MAX_OUT) this.log.record.out.push([this.from + this.now / 1e6, text]);
    }

    #end(how) {
        this.dead = true;
        this.finish(how);
        return new Promise(() => {});
    }

    /** One line of the script (see judge.d.mts). */
    #act(s, ms) {
        const { task, log } = this;
        if (s.press) {
            this.board.press(s.press, true);
            log.record.pressed.push(ms);
            if (s.for) task.todo.push({ at: ms + s.for, release: s.press });
        } else if (s.release) this.board.press(s.release, false);
        else if (s.type !== undefined) for (const c of new TextEncoder().encode(s.type)) this.module._sim_stdin(c);
        else if (s.set) {
            const [part, prop, value] = s.set;
            const p = task.circuit.parts.find((q) => q.id === part);
            if (p) p.props = { ...p.props, [prop]: value };
            task.apply();
        }
    }

    yield(now) {
        if (this.dead) return new Promise(() => {});
        this.net.next(now);
        const { task, log } = this;
        const ms = this.from + now / 1e6;
        if (now / 1e6 >= this.next) {
            this.reach(now);
            log.look(JSON.parse(this.board.frame(now, STEP_MS / 1e3)), ms);
            this.next += STEP_MS;
            for (const s of task.todo) {
                // Something to do when a LED comes on.
                if (s.at === undefined && log.record.lit[s.lit]?.at(-1) > 0.02) s.at = ms + s.after;
            }
            const due = task.todo.filter((s) => s.at <= ms);
            task.todo = task.todo.filter((s) => !(s.at <= ms));
            for (const s of due) {
                if (s.restart) return this.#end({ off: s.restart });
                this.#act(s, ms);
            }
            this.poke();
        }
        if (ms >= task.limit) return this.#end({ over: true });
        return this.next * 1e6;
    }

    reboot(cause, sleepMs) {
        this.#end({ cause, off: sleepMs });
    }
}

/**
 * `create` makes the MicroPython module, `net` is the network around the board;
 * the rest is `{files, program, circuit, catalog, signals, seconds, script}`.
 */
export async function judge(create, board, net, { files, program, clock = 0, ...task }) {
    const circuit = JSON.parse(task.circuit);
    const log = new Log(circuit.parts.map((p) => p.id));
    const run = {
        circuit,
        apply: () => board.setCircuit(JSON.stringify(circuit), task.catalog, task.signals),
        limit: task.seconds * 1e3,
        todo: task.script.map((s) => ({ ...s })),
    };
    run.apply();
    let from = 0;
    let cause = POWER_ON;
    let flash = null;
    let slept = 0;
    let scratch = null;
    for (;;) {
        // The first start is Thonny's "run"; after that the board starts main.py by itself.
        const first = !log.record.starts.length;
        log.record.starts.push(from);
        if (!first) board.reset();
        board.setWallClock(clock + from / 1e3);
        net.powerOn(slept);
        const host = new Judge(board, first ? files : [], net, run, log, from);
        host.module = await create({ host });
        const at = host.module._sim_flash_fs();
        if (flash) host.module.HEAPU8.set(flash, at);
        if (scratch) host.scratch(scratch);
        const end = await new Promise((resolve, reject) => {
            host.done.then(resolve);
            host.module.ccall("sim_main", null, ["number", "number", "string", "number"], [cause, 12345, first ? program : "", setByPc(task.circuit) ? clock : 0], { async: true }).catch(reject);
        });
        if (end.over) return log.record;
        flash = host.module.HEAPU8.slice(at, at + FLASH_BYTES);
        const off = Math.min(end.off, run.limit);
        from += host.now / 1e6;
        log.rest(from + off - log.steps * STEP_MS);
        from = log.steps * STEP_MS;
        slept = off;
        // A power cut has no cause of its own.
        scratch = end.cause === undefined ? null : host.scratch();
        cause = end.cause ?? POWER_ON;
        if (from >= run.limit || log.record.starts.length > 200) {
            log.record.end = "reboot";
            return log.record;
        }
    }
}
