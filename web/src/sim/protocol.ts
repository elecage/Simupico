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
  router: { on: boolean; ssid: string; password: string; rssi: number };
  board: { joined: boolean; ip: string | null; name: string; mac: string | null };
  ap: { ssid: string; open: boolean } | null;
  phone: { ip: string; onAp: boolean };
  pcLog: { at: number; kind: "http"; from: string; text: string }[];
  streams: { port: number; packets: number; bytes: number; last: Uint8Array; from: string }[];
  /** Version of the release on the PC. */
  version: string | null;
  anonymous: boolean;
  clients: { id: string; topics: string[] }[];
  messages: { at: number; broker: "home" | "public"; topic: string; payload: string; retain: boolean; from: string }[];
  entities: Entity[];
}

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
