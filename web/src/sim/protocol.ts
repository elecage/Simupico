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

export type ToWorker =
  | { type: "circuit"; circuit: string; catalog: string; signals: string }
  | { type: "run"; files: BoardFile[]; program: string }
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
  | { type: "state"; state: RunState };
