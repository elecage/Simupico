/** Messages between the page and the simulation worker. */
import type { TftView, VisualState } from "../parts/types";

/** What one part shows over a frame (`simupico_circuit::sim::PartVisual`). */
export interface PartFrame extends Omit<VisualState, "brightness" | "channels" | "tft"> {
  id: string;
  brightness?: number[];
  tft?: TftView & { pixels?: Uint8Array };
}

export interface SimFrame {
  /** Board time since power-on (ms). */
  timeMs: number;
  /** Fraction of the frame the board's LED was lit. */
  led: number;
  parts: PartFrame[];
  warnings: string[];
  /** Board time per real time while it is not waiting (1 = keeps up). */
  speed: number;
}

export interface BoardFile {
  path: string;
  data: Uint8Array<ArrayBuffer>;
}

/** What the machines around the board show (`Lab.snapshot()` in host/net/lab.mjs). */
export interface NetView {
  /** Time of the network (ms); it goes on when the board restarts. */
  now: number;
  /** `wan`: the line to the Internet is in. */
  router: { on: boolean; wan: boolean; ssid: string; password: string; rssi: number };
  board: { joined: boolean; ip: string | null; name: string; mac: string | null };
  ap: { ssid: string; open: boolean } | null;
  phone: { ip: string; onAp: boolean };
  ble: BleView;
  pcLog: { at: number; kind: "http"; from: string; text: string }[];
  streams: { port: number; packets: number; bytes: number; last: Uint8Array; from: string }[];
  /** Version of the release on the PC. */
  version: string | null;
  /** Chats with the bot; `waiting` messages it has not fetched. */
  telegram: { messages: { at: number; chat: number; bot: boolean; text: string }[]; waiting: number; polling: boolean };
  /** Requests to the model services, which are only imitated. */
  models: { up: boolean; log: { at: number; who: string; asked: string; answered: string; input: number; output: number; status: number }[] };
  /** The agent on the PC (chapter 36). */
  agent: { busy: boolean; log: { at: number; who: "me" | "agent" | "tool" | "error"; text: string }[] };
  anonymous: boolean;
  clients: { id: string; topics: string[] }[];
  messages: { at: number; broker: "home" | "public"; topic: string; payload: string; retain: boolean; from: string }[];
  entities: Entity[];
}

/** The phone's Bluetooth app and Home Assistant's receiver (`Ble.snapshot()` in host/net/ble.mjs). */
export interface BleView {
  /** The board's radio is on. */
  on: boolean;
  scanning: boolean;
  found: BleDevice[];
  /** How the last connection ended, if not by the phone. */
  ended: "gone" | "closed" | null;
  conn: BleConnection | null;
  bthome: { addr: string; name: string; added: boolean; packet: number | null; at: number; values: { name: string; unit: string; state: string; binary: boolean }[] }[];
}
export interface BleDevice {
  addr: string;
  random: boolean;
  name: string;
  connectable: boolean;
  intervalMs: number;
  rssi: number;
  last: number;
  data: Uint8Array;
  rsp: Uint8Array;
}
export interface BleConnection {
  state: "connecting" | "open";
  addr: string;
  name: string;
  mtu: number;
  services: { uuid: string; chars: BleChar[] }[];
  log: { at: number; handle: number; value: Uint8Array; how: "read" | "write" | "notify" | "indicate" }[];
}
export interface BleChar {
  handle: number;
  uuid: string;
  props: number;
  subscribed: boolean;
  /** What came last, and how many so far. */
  value?: Uint8Array;
  at?: number;
  count?: number;
}
/** A method of `Ble` and what it takes. */
export type BleOp =
  | ["scan", boolean]
  | ["connect", string]
  | ["disconnect"]
  | ["read", number]
  | ["write", number, Uint8Array]
  | ["subscribe", number, boolean]
  | ["requestMtu"]
  | ["add", string];

/** One thing Home Assistant shows of a device. */
export interface Entity {
  id: string;
  component: string;
  name: string;
  device: string;
  unit: string;
  on: string;
  state: string | null;
  online: boolean;
}

/** What a person does in the network. */
export type NetAction =
  | { do: "router"; change: Partial<NetView["router"]> }
  | { do: "home" }
  | { do: "anonymous"; on: boolean }
  | { do: "command"; id: string; value: boolean | string }
  | { do: "publish"; broker: "home" | "public"; topic: string; payload: string; retain: boolean }
  | { do: "ble"; op: BleOp }
  | { do: "telegram"; chat: number; text: string }
  | { do: "models"; up: boolean }
  | { do: "agent"; ip: string; token: string; text: string }
  | { do: "release"; files: Record<string, string>; version: string; key: string }
  /** The phone joins the board's access point: answers `null` or what went wrong. */
  | { do: "join"; password: string; id: number }
  | { do: "fetch"; request: PhoneRequest; id: number };

export interface PhoneRequest {
  url: string;
  method?: string;
  headers?: Record<string, string>;
  body?: string;
}
export type PhoneAnswer = { ms: number } & ({ status: number; headers: Record<string, string>; body: Uint8Array } | { error: string });

export type ToWorker =
  | { type: "circuit"; circuit: string; catalog: string; signals: string }
  | { type: "run"; files: BoardFile[]; program: string }
  /** What mip finds on the virtual Internet. */
  | { type: "packages"; packages: Record<string, Record<string, string>> }
  /** Another project: the machines of the network forget the last one. */
  | { type: "newNet" }
  | { type: "net"; action: NetAction }
  /** Ends the deep sleep now, as if its time had passed. */
  | { type: "wake" }
  | { type: "stop" }
  | { type: "pause"; paused: boolean }
  /** Forget what programs wrote to the board's flash. */
  | { type: "erase" }
  | { type: "stdin"; data: Uint8Array }
  | { type: "press"; part: string; down: boolean }
  | { type: "rotate"; part: string; detents: number };

/** `running`: a program runs; `prompt`: at `>>>`; `sleep`: deep sleep until it starts again. */
export type RunState = "off" | "running" | "prompt" | "sleep";

export type FromWorker =
  | { type: "ready" }
  | { type: "failed"; message: string }
  | { type: "frame"; frame: SimFrame; out: string }
  | { type: "state"; state: RunState }
  | { type: "net"; net: NetView }
  | { type: "answer"; id: number; answer: unknown };
