// Runs the board: MicroPython (port/) and the circuit (crates/board), kept to
// real time, away from the page's thread.
import { BoardHost, setByPc } from "../../../host/board-host.mjs";
import { Lab } from "../../../host/net/lab.mjs";
import initBoard, { Board } from "../../../crates/board/pkg/simupico_board.js";
// @ts-ignore: built by Emscripten, has no types
import createSimupico from "../../../port/build/simupico.mjs";
import wasmUrl from "../../../port/build/simupico.wasm?url";
import type { BoardFile, FromWorker, NetAction, NetView, PartFrame, RunState, SimFrame, ToWorker } from "./protocol";
import { attachTftPixels, tftPosted } from "./tftStore";

const post = (m: FromWorker, transfer: Transferable[] = []) => (self as unknown as Worker).postMessage(m, transfer);

const FRAME_MS = 1000 / 60;
/** Let the page's messages in at least this often (ms). */
const SLICE_MS = 10;
/** Further behind real time than this (ms), the board's clock just runs slower. */
const MAX_LAG_MS = 100;
const PROMPT = "\r\n>>> ";
const FLASH_BYTES = 0x280000;
/** Text kept for one message when a program prints without pause. */
const MAX_OUT = 20_000;
const CAUSE_POWER_ON = 1;

let board: Board;
let compiled: Promise<WebAssembly.Module>;
let current: PageHost | null = null;
let paused = false;
/** The file system of the last run: a real board keeps its files too. */
let flash: Uint8Array | null = null;
let state: RunState = "off";

/** The network around the board. It is there also while the board is off. */
let lab: Lab;
let packages: Record<string, Record<string, string>> = {};
let labChanged = false;
/** Seconds of deep sleep that were passed over. */
let skipped = 0;
const wall = () => Date.now() / 1000 + skipped;
const localTime = () => wall() - new Date().getTimezoneOffset() * 60;
/** The board's clock is set when it starts, as Thonny does. */
let pcClock = false;
/** Between a reset and the next start the network runs by itself. */
let boardOn = false;
const NET_MS = 100;

function newLab() {
  const old = lab?.net.router;
  lab = new Lab({ wall: wall(), packages });
  if (old) lab.net.setRouter({ on: old.on, ssid: old.ssid, password: old.password, rssi: old.rssi });
  lab.onChange = () => (labChanged = true);
  labChanged = true;
}

function radioOff() {
  boardOn = false;
  lab.net.powerOn();
}

function act(a: NetAction) {
  const answer = (id: number) => (value: unknown) => post({ type: "answer", id, answer: value });
  switch (a.do) {
    case "router":
      return lab.net.setRouter(a.change);
    case "home":
      return lab.phoneHome();
    case "anonymous":
      lab.broker.anonymous = a.on;
      labChanged = true;
      return;
    case "command":
      return lab.command(a.id, a.value);
    case "publish":
      return lab.publish(a.broker, a.topic, a.payload, a.retain);
    case "telegram":
      return lab.telegram.say(a.chat, a.text);
    case "models":
      lab.models.up = a.up;
      labChanged = true;
      return;
    case "agent":
      return lab.agent.ask(a.ip, a.token, a.text);
    case "release":
      return lab.release(a.files, a.version, a.key);
    case "ble": {
      const [method, ...args] = a.op;
      return void (lab.net.bluetooth[method] as (...args: unknown[]) => unknown).apply(lab.net.bluetooth, args);
    }
    case "join":
      return void lab.phoneJoin(a.password).then(answer(a.id));
    case "fetch":
      return void lab.fetch(a.request.url, a.request).then(answer(a.id));
  }
}

let netTime = performance.now();
setInterval(() => {
  const t = performance.now();
  // (A page in the background is called rarely.)
  if (lab && !boardOn && !paused) lab.net.pass(Math.min(t - netTime, 5000));
  netTime = t;
  if (!labChanged) return;
  labChanged = false;
  post({ type: "net", net: lab.snapshot() as unknown as NetView });
}, NET_MS);

function setState(s: RunState) {
  if (s !== state) post({ type: "state", state: (state = s) });
}

/** Resolves after the messages that wait have been handled. */
const channel = new MessageChannel();
const turns: (() => void)[] = [];
channel.port1.onmessage = () => turns.shift()?.();
const turn = () => new Promise<void>((resolve) => (turns.push(resolve), channel.port2.postMessage(0)));
const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

class PageHost extends BoardHost {
  dead = false;
  wake = () => {};
  #out = "";
  #tail = "";
  #decoder = new TextDecoder();
  /** Real and board time (ms) that belong together. */
  #real = performance.now();
  #sim = 0;
  #lastTurn = performance.now();
  #lastFrame = performance.now();
  #frameSim = 0;
  #litSince: number | null = null;
  #lit = 0;
  /** Real time spent computing, for the speed. */
  #busy = 0;
  #busyFrom = performance.now();
  #speed = 1;

  onLed(now: number, on: boolean) {
    if (on) this.#litSince = now;
    else if (this.#litSince !== null) {
      this.#lit += now - this.#litSince;
      this.#litSince = null;
    }
  }

  stdout(bytes: Uint8Array) {
    const text = this.#decoder.decode(bytes, { stream: true });
    this.#out += text;
    if (this.#out.length > MAX_OUT) this.#out = `${this.#out.slice(0, 200)}\r\n…\r\n${this.#out.slice(-MAX_OUT / 2)}`;
    this.#tail = (this.#tail + text).slice(-PROMPT.length);
    if (this.#tail === PROMPT) setState("prompt");
  }

  yield(now: number): number | Promise<number> {
    if (this.dead) return new Promise(() => {});
    // The machines around know what time it is before a person acts on them.
    lab.net.next(now);
    const t = performance.now();
    this.#frame(now, t);
    const sim = now / 1e6;
    let ahead = sim - this.#sim - (t - this.#real);
    if (ahead < -MAX_LAG_MS) {
      // Too slow to keep up: go on from here.
      this.#real = t;
      this.#sim = sim;
      ahead = 0;
    }
    if (ahead < 2 && t - this.#lastTurn < SLICE_MS && !paused) return this.#until(sim, ahead);
    this.reach(now);
    return this.#rest(ahead);
  }

  /** When (ns) to come back: about when real time gets there. */
  #until(sim: number, ahead: number) {
    return (sim + Math.min(8, Math.max(1, 4 - ahead))) * 1e6;
  }

  async #rest(ahead: number): Promise<number> {
    const before = performance.now();
    this.#busy += before - this.#busyFrom;
    if (ahead >= 2) await sleep(ahead);
    else await turn();
    while (paused && !this.dead) await sleep(30);
    if (this.dead) return new Promise(() => {});
    const t = performance.now();
    if (t - before > MAX_LAG_MS) {
      // It was paused, or the page slept: that time did not pass on the board.
      this.#real += t - before - Math.max(0, ahead);
    }
    this.#lastTurn = this.#busyFrom = t;
    // What was pressed or typed meanwhile shows on the pins.
    this.poke();
    const sim = this.now / 1e6;
    return this.#until(Math.max(sim, 0), 0);
  }

  #frame(now: number, t: number) {
    if (t - this.#lastFrame < FRAME_MS) return;
    const span = now - this.#frameSim;
    if (span <= 0) return;
    if (this.#litSince !== null) {
      this.#lit += now - this.#litSince;
      this.#litSince = now;
    }
    const busy = this.#busy + (t - this.#busyFrom);
    this.#busyFrom = t;
    this.#busy = 0;
    this.#speed += 0.1 * (Math.min(1, span / 1e6 / Math.max(busy, t - this.#lastFrame)) - this.#speed);
    const parts = JSON.parse(this.board.frame(now, span / 1e9)) as PartFrame[];
    const frame: SimFrame = {
      timeMs: now / 1e6,
      led: Math.min(1, this.#lit / span),
      parts,
      warnings: JSON.parse(this.board.warnings()) as string[],
      speed: this.#speed,
    };
    this.#lit = 0;
    this.#frameSim = now;
    this.#lastFrame = t;
    attachTftPixels(frame, (id) => this.board.tftPixels(id) ?? new Uint8Array());
    post({ type: "frame", frame, out: this.#out }, tftPosted());
    this.#out = "";
  }

  keepFlash() {
    const at = this.module?._sim_flash_fs?.();
    if (at) flash = this.module.HEAPU8.slice(at, at + FLASH_BYTES);
  }

  reboot(cause: number, sleepMs: number) {
    this.#lastFrame = 0;
    this.#frame(Math.max(this.now, this.#frameSim) + 1, performance.now());
    this.keepFlash();
    this.dead = true;
    radioOff();
    void (async () => {
      if (sleepMs > 0) {
        setState("sleep");
        // Without a time it sleeps until the program is started again.
        await (Number.isFinite(sleepMs) ? this.#asleep(sleepMs) : new Promise(() => {}));
      }
      // A real reset: the board starts main.py by itself.
      if (current === this) void start([], "", cause, this.scratch());
    })();
  }

  /** Ends early when the student does not want to wait. */
  async #asleep(ms: number) {
    const until = performance.now() + ms;
    await Promise.race([sleep(ms), new Promise<void>((resolve) => (this.wake = resolve))]);
    const left = until - performance.now();
    if (left <= 0 || current !== this) return;
    skipped += left / 1000;
    lab.net.pass(left);
  }

  /** The last words of a program that is being stopped. */
  flush() {
    this.#lastFrame = 0;
    this.#frame(Math.max(this.now, this.#frameSim) + 1, performance.now());
  }
}

async function start(files: BoardFile[], program: string, cause: number, scratch?: Uint32Array[]) {
  board.reset();
  board.setWallClock(localTime());
  const host = new PageHost(board, files, lab.net);
  current = host;
  const module = await createSimupico({
    host,
    instantiateWasm(imports: WebAssembly.Imports, done: (i: WebAssembly.Instance) => void) {
      void compiled.then((m) => WebAssembly.instantiate(m, imports)).then(done);
      return {};
    },
  });
  if (current !== host) return;
  host.module = module;
  if (flash) module.HEAPU8.set(flash, module._sim_flash_fs());
  if (scratch) host.scratch(scratch);
  setState("running");
  lab.net.setWall(wall());
  lab.net.powerOn();
  boardOn = true;
  try {
    await module.ccall("sim_main", null, ["number", "number", "string", "number"], [cause, crypto.getRandomValues(new Uint32Array(1))[0], program, pcClock ? localTime() : 0], { async: true });
  } catch (e) {
    if (current === host) post({ type: "failed", message: String((e as Error)?.message ?? e) });
  }
}

function stop() {
  if (!current) return;
  if (!current.dead && current.module) {
    current.flush();
    current.keepFlash();
  }
  current.dead = true;
  current = null;
  radioOff();
  setState("off");
}

self.onmessage = async ({ data: m }: MessageEvent<ToWorker>) => {
  await ready;
  switch (m.type) {
    case "circuit":
      board.setCircuit(m.circuit, m.catalog, m.signals);
      pcClock = setByPc(m.circuit);
      current?.module && current.poke();
      break;
    case "run":
      stop();
      paused = false;
      void start(m.files, m.program, CAUSE_POWER_ON);
      break;
    case "packages":
      packages = lab.packages = m.packages;
      break;
    case "newNet":
      newLab();
      break;
    case "net":
      act(m.action);
      break;
    case "wake":
      current?.wake();
      break;
    case "stop":
      stop();
      break;
    case "pause":
      paused = m.paused;
      break;
    case "erase":
      flash = null;
      break;
    case "stdin":
      if (!current?.module) break;
      if (state === "prompt" && m.data.includes(13)) setState("running");
      for (const c of m.data) current.module._sim_stdin(c);
      break;
    case "press":
      board.press(m.part, m.down);
      if (current?.module) current.poke();
      break;
    case "rotate":
      board.rotate(m.part, m.detents);
      if (current?.module) current.poke();
      break;
  }
};

const ready = (async () => {
  try {
    compiled = WebAssembly.compileStreaming(fetch(wasmUrl)).catch(async () => WebAssembly.compile(await (await fetch(wasmUrl)).arrayBuffer()));
    await Promise.all([initBoard(), compiled]);
    board = new Board();
    newLab();
    post({ type: "ready" });
  } catch (e) {
    post({ type: "failed", message: String((e as Error)?.message ?? e) });
  }
})();
