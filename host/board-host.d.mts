import type { Board } from "../crates/board/pkg/simupico_board.js";
import type { Network } from "./net/network.mjs";

export function setByPc(circuit: string): boolean;

export class BoardHost {
    constructor(board: Board, files: { path: string; data: Uint8Array }[], net: Network);
    board: Board;
    files: { path: string; data: Uint8Array }[];
    net: Network;
    module: any;
    now: number;
    led: boolean;
    reach(now: number): void;
    poke(): void;
    scratch(keep?: Uint32Array[]): Uint32Array[];
    onLed(now: number, on: boolean): void;
    onUart(now: number, id: number, byte: number): void;
    stdout(bytes: Uint8Array): void;
    yield(now: number): number | Promise<number>;
    reboot(cause: number, sleepMs: number): void;
}
