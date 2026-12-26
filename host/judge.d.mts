import type { Board } from "../crates/board/pkg/simupico_board.js";
import type { Lab } from "./net/lab.mjs";

/** One thing done to the board while the program runs; times in ms. */
export type Step =
    | { at: number; press: string; for: number }
    | { at: number; set: [part: string, prop: string, value: string | number] }
    /** Typed into the serial console. */
    | { at: number; type: string }
    /** The power goes off for so long; then the board starts main.py. */
    | { at: number; restart: number }
    /** Shaken along a sine for a while: size and Hz. */
    | { at: number; wave: [part: string, prop: string, size: number, hz: number]; for: number }
    /** The phone's browser asks the board for a path. */
    | { at: number; web: string; method?: string; body?: string; token?: string }
    /** Someone publishes to the home server's broker. */
    | { at: number; mqtt: [topic: string, payload: string] }
    /** Every switch the board has registered in Home Assistant is turned. */
    | { at: number; home: boolean }
    | { at: number; router: boolean }
    /** The PC offers this version of app.py. */
    | { at: number; release: string }
    /** The phone's Bluetooth app connects to a name and asks for notifications (takes 3 s). */
    | { at: number; phone: string }
    /** The app writes a text to the first characteristic that takes one, or reads the first it can. */
    | { at: number; ble: string }
    | { at: number; read: true }
    /** `after` ms after this LED came on. */
    | { lit: string; after: number; press: string; for: number };
export type Script = Step[];

/** What the network around the board saw; times (ms) as in the recording. */
export interface NetRecording {
    /** Unix time (UTC) when the recording began. */
    wall: number;
    /** When the board got an address, and lost it. */
    joined: [number, boolean][];
    /** The phone's requests; `status` is null when no answer came. */
    web: { at: number; method: string; path: string; status: number | null; body: string; ms?: number }[];
    /** What the PC's server was sent or asked for. */
    pc: [number, string][];
    /** Messages at the home broker: topic, payload, retained. */
    mqtt: [number, string, string, boolean][];
    /** What Home Assistant knows at the end. */
    entities: { component: string; name: string; state: string | null; online: boolean }[];
    /** The phone's Bluetooth: `found`, `missing`, `read`, `notify` or `indicate`, and the bytes in hex. */
    ble: [number, string, string][];
}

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
    /** Speed of each motor (rpm). */
    rpm: Record<string, number[]>;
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
    net: NetRecording;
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
export function judge(create: (options: { host: unknown }) => Promise<unknown>, board: Board, lab: Lab, task: Task): Promise<Recording>;
