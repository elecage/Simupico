import type { Board } from "../crates/board/pkg/simupico_board.js";
import type { Network } from "./net/network.mjs";

export type Script = ({ at: number; press: string; for: number } | { at: number; set: [part: string, prop: string, value: string | number] } | { lit: string; after: number; press: string; for: number })[];

export interface Recording {
    /** Time between two looks at the parts (ms). */
    step: number;
    /** Brightness of each LED, 0–1, over every step. */
    lit: Record<string, number[]>;
    /** Frequency of each buzzer (Hz), 0: silent. */
    tone: Record<string, number[]>;
    /** What was printed, and when (ms). */
    out: [number, string][];
    /** When the script pressed a button (ms). */
    pressed: number[];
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
