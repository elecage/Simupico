// Runs a program on a board of its own, faster than real time, while a script
// presses buttons, turns knobs and uses the network around the board, and
// records what the parts did and what arrived. The page's exercises and their
// tests both use it; what is right is decided elsewhere.
import { BoardHost, setByPc } from "./board-host.mjs";
import { PROP } from "./net/ble.mjs";
import { hex } from "./net/sha256.mjs";

/** How often the parts are looked at (ms). */
export const STEP_MS = 10;
const MAX_OUT = 200_000;
const FLASH_BYTES = 0x280000;
const POWER_ON = 1;

/** What the parts did, over every start of the board: times go on through a restart. */
class Log {
    constructor(parts) {
        this.record = { step: STEP_MS, parts, lit: {}, tone: {}, turn: {}, rpm: {}, lost: {}, screen: {}, pixels: {}, clock: {}, out: [], pressed: [], starts: [], end: "time" };
        this.steps = 0;
        this.length = 0;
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
        const { lit, tone, turn, rpm, lost, screen, pixels, clock } = this.record;
        for (const p of parts) {
            if (p.brightness) this.#track(lit, p.id, Math.max(...p.brightness));
            if (p.on !== undefined) this.#track(tone, p.id, p.on > 0 ? (p.freq ?? 0) : 0);
            if (p.angle !== undefined) this.#track(turn, p.id, p.angle);
            if (p.rpm !== undefined) this.#track(rpm, p.id, p.rpm);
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
            for (const id of Object.keys(this.record.rpm)) this.#track(this.record.rpm, id, 0);
            for (const [id, v] of Object.entries(this.record.turn)) this.#track(this.record.turn, id, v.at(-1));
            this.steps++;
        }
    }
}

/** Services every BLE device has: name, appearance and the like. */
const EVERY_DEVICE = ["1800", "1801"];

/** What a person and the machines at home do with the board, and what they get from it. */
class Around {
    constructor(lab) {
        this.lab = lab;
        const net = lab.net;
        // The network's clock starts with the recording and goes on through restarts.
        this.record = { wall: net.wall(), joined: [], web: [], pc: [], mqtt: [], entities: [], ble: [] };
        net.bluetooth.onReceive = (_handle, value, how) => this.record.ble.push([net.now, how, hex(value)]);
    }

    look(ms) {
        const { joined } = this.record;
        const now = !!this.lab.net.board.ip;
        if ((joined.at(-1)?.[1] ?? false) !== now) joined.push([ms, now]);
    }

    async #fetch(path, { method = "GET", body, token }) {
        const { lab, record } = this;
        const { ip } = lab.net.board;
        const answer = { at: lab.net.now, method, path, status: null, body: "" };
        record.web.push(answer);
        if (!ip) return;
        const headers = { ...(token && { "X-Token": token }), ...(body && { "Content-Type": "application/json" }) };
        const r = await lab.fetch(`http://${ip}${path}`, { method, headers, body });
        Object.assign(answer, { status: r.status ?? null, body: typeof r.body === "string" ? r.body : new TextDecoder().decode(r.body ?? new Uint8Array()), ms: r.ms });
    }

    /** The characteristics of the program's own services that allow `what`. */
    #chars(what) {
        const services = this.lab.net.bluetooth.snapshot().conn?.services ?? [];
        return services.filter((s) => !EVERY_DEVICE.includes(s.uuid)).flatMap((s) => s.chars).filter((c) => c.props & what);
    }

    /** The phone looks for a device by name, connects and turns its notifications on. */
    #phone(name) {
        const { net } = this.lab;
        const { bluetooth } = net;
        bluetooth.scan(true);
        net.after(1000, () => {
            const d = bluetooth.snapshot().found.find((f) => f.name === name && f.connectable);
            this.record.ble.push([net.now, d ? "found" : "missing", ""]);
            if (!d) return bluetooth.scan(false);
            bluetooth.connect(d.addr);
            net.after(1500, () => {
                for (const c of this.#chars(PROP.NOTIFY)) void bluetooth.subscribe(c.handle, true);
            });
        });
    }

    act(s) {
        const { lab } = this;
        const { bluetooth } = lab.net;
        if (s.web !== undefined) void this.#fetch(s.web, s);
        else if (s.mqtt) lab.publish("home", ...s.mqtt, false);
        else if (s.home !== undefined) for (const e of lab.entities.values()) e.component === "switch" && lab.command(e.id, s.home);
        else if (s.router !== undefined) lab.net.setRouter({ on: s.router });
        else if (s.release) lab.release({ "app.py": "print('app')\n" }, s.release);
        else if (s.phone) this.#phone(s.phone);
        else if (s.ble !== undefined) for (const c of this.#chars(PROP.WRITE | PROP.WRITE_NO_RESPONSE).slice(0, 1)) void bluetooth.write(c.handle, new TextEncoder().encode(s.ble));
        else if (s.read) for (const c of this.#chars(PROP.READ).slice(0, 1)) void bluetooth.read(c.handle);
    }

    finish() {
        const view = this.lab.snapshot();
        this.record.pc = view.pcLog.map((m) => [m.at, m.text]);
        this.record.mqtt = view.messages.filter((m) => m.broker === "home").map((m) => [m.at, m.topic, m.payload, m.retain]);
        this.record.entities = view.entities.map((e) => ({ component: e.component, name: e.name, state: e.state, online: e.online }));
        return this.record;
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
            if (s.for) task.todo.push({ at: ms + s.for, letGo: s.press });
        } else if (s.letGo) this.board.press(s.letGo, false);
        else if (s.type !== undefined) for (const c of new TextEncoder().encode(s.type)) this.module._sim_stdin(c);
        else if (s.set) this.#set(...s.set);
        else if (s.wave) task.waves.push({ from: ms, to: ms + s.for, wave: s.wave });
        else task.around.act(s);
    }

    #set(part, prop, value) {
        const p = this.task.circuit.parts.find((q) => q.id === part);
        if (p) p.props = { ...p.props, [prop]: value };
        this.task.apply();
    }

    /** What a hand or a machine shakes follows a sine; at the end it is back at 0. */
    #shake(ms) {
        const { task } = this;
        for (const { from, to, wave: [part, prop, size, hz] } of task.waves) {
            this.#set(part, prop, ms < to ? size * Math.sin((2 * Math.PI * hz * (ms - from)) / 1e3) : 0);
        }
        task.waves = task.waves.filter((w) => ms < w.to);
    }

    yield(now) {
        if (this.dead) return new Promise(() => {});
        this.net.next(now);
        const { task, log } = this;
        const ms = this.from + now / 1e6;
        if (now / 1e6 >= this.next) {
            this.reach(now);
            log.look(JSON.parse(this.board.frame(now, STEP_MS / 1e3)), ms);
            task.around.look(ms);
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
            this.#shake(ms);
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
 * `create` makes the MicroPython module, `lab` is the network around the board;
 * the rest is `{files, program, circuit, catalog, signals, seconds, script}`.
 */
export async function judge(create, board, lab, { files, program, clock = 0, ...task }) {
    const { net } = lab;
    const circuit = JSON.parse(task.circuit);
    const log = new Log(circuit.parts.map((p) => p.id));
    const run = {
        circuit,
        apply: () => board.setCircuit(JSON.stringify(circuit), task.catalog, task.signals),
        limit: task.seconds * 1e3,
        around: new Around(lab),
        waves: [],
        todo: task.script.map((s) => ({ ...s })),
    };
    run.apply();
    const recording = () => Object.assign(log.record, { net: run.around.finish() });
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
        if (end.over) return recording();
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
            return recording();
        }
    }
}
