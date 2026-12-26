import type { Board } from "../crates/board/pkg/simupico_board.js";
import type { Network } from "./net/network.mjs";

/** One thing done to the board while the program runs; times in ms. */
export type Step =
    | { at: number; press: string; for: number }
    | { at: number; set: [part: string, prop: string, value: string | number] }
    /** Typed into the serial console. */
    | { at: number; type: string }
    /** The power goes off for so long; then the board starts main.py. */
    | { at: number; restart: number }
    /** `after` ms after this LED came on. */
    | { lit: string; after: number; press: string; for: number };
export type Script = Step[];

export interface Recording {
    /** Time between two looks at the parts (ms). */
    step: number;
    /** Every part of the circuit. */
    parts: string[];
    /** Brightness of each LED, 0–1, over every step. */
    lit: Record<string, number[]>;
    /** Frequency of each buzzer (Hz), 0: silent. */
    tone: Record<string, number[]>;
    /** Angle of each servo, motor and stepper (degrees). */
    turn: Record<string, number[]>;
    /** Steps each stepper lost. */
    lost: Record<string, number>;
    /** Every new picture of each OLED: when, 64 rows of 128 pixels (MSB first, base64). */
    screen: Record<string, [number, string][]>;
    /** NeoPixel colours (0xRRGGBB) whenever they change. */
    pixels: Record<string, [number, number[]][]>;
    /** The time each clock chip shows, whenever it changes. */
    clock: Record<string, [number, string][]>;
    /** What was printed, and when (ms). */
    out: [number, string][];
    /** When the script pressed a button (ms). */
    pressed: number[];
    /** When the board started: once, and after every reset, deep sleep and power cut. */
    starts: number[];
    end: "time" | "reboot";
}

export interface Task {
    files: { path: string; data: Uint8Array }[];
    program: string;
    circuit: string;
    catalog: string;
    signals: string;
    seconds: number;
    script: Script;
    /** Unix time (local) for a board whose clock is set from the PC. */
    clock?: number;
}
export function judge(create: (options: { host: unknown }) => Promise<unknown>, board: Board, net: Network, task: Task): Promise<Recording>;
