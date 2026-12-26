import type { Board } from "../crates/board/pkg/simupico_board.js";

export class BoardHost {
    constructor(board: Board, files: { path: string; data: Uint8Array }[]);
    board: Board;
    files: { path: string; data: Uint8Array }[];
    module: any;
    now: number;
    led: boolean;
    poke(): void;
    onLed(now: number, on: boolean): void;
    onUart(now: number, id: number, byte: number): void;
    stdout(bytes: Uint8Array): void;
    yield(now: number): number | Promise<number>;
    reboot(cause: number, sleepMs: number): void;
}
