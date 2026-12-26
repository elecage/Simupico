// Questions the exercises ask about a recording (host/judge.mjs).
import type { Recording } from "../../../host/judge.mjs";

/** Dimmer than this a LED counts as off. */
const LIT = 0.02;

export interface Span {
  from: number;
  to: number;
}

export class Rec {
  readonly out: string;
  /** Complete lines the program printed, with their time (ms). */
  readonly lines: { at: number; text: string }[] = [];
  /** The error the program ended with. */
  readonly error: string | null;
  readonly length: number;

  constructor(
    readonly raw: Recording,
    /** The student's program. */
    readonly source = "",
  ) {
    let line = "";
    let start = 0;
    let prompt = false;
    const end = (at: number) => {
      // What comes after the program is the prompt's, until the board starts again.
      if (/^MicroPython v[\d.]+ on /.test(line)) prompt = true;
      if (!prompt) this.lines.push({ at, text: line.trimEnd() });
      line = "";
    };
    for (const [at, s] of raw.out) {
      if (at >= raw.starts[start + 1]) {
        if (line.trim()) end(at);
        line = "";
        prompt = false;
        start++;
      }
      for (const c of s) {
        if (c === "\n") end(at);
        else line += c;
      }
    }
    if (line.trim()) end(raw.out.at(-1)![0]);
    this.out = this.lines.map((l) => l.text).join("\n");
    const trace = this.out.lastIndexOf("Traceback");
    this.error = trace < 0 ? null : (this.lines.filter((l) => /^\w*(Error|Exception|Interrupt)\b/.test(l.text)).at(-1)?.text ?? "Traceback");
    this.length = Math.max(0, ...[raw.lit, raw.tone, raw.turn].flatMap((of) => Object.values(of).map((v) => v.length))) * raw.step;
  }

  #cut(values: number[] = [], from: number, to: number) {
    return values.slice(Math.round(from / this.raw.step), Math.round(to / this.raw.step));
  }

  has(id: string) {
    return this.raw.parts.includes(id);
  }
  /** Mean brightness from `from` to `to` (ms). */
  level(id: string, from: number, to: number): number {
    const v = this.#cut(this.raw.lit[id], from, to);
    return v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);
  }
  /** Whether it was on (or off) all the time. */
  always(id: string, on: boolean, from: number, to: number): boolean {
    const v = this.#cut(this.raw.lit[id], from, to);
    return v.length > 0 && v.every((x) => x > LIT === on);
  }
  /** The times it was on. */
  pulses(id: string): Span[] {
    return spans((this.raw.lit[id] ?? []).map((x) => x > LIT), this.raw.step);
  }
  brightness(id: string): number[] {
    return this.raw.lit[id] ?? [];
  }
  /** The tones of a buzzer: neighbours of about the same pitch are one. */
  tones(id: string): (Span & { hz: number })[] {
    const v = this.raw.tone[id] ?? [];
    const step = this.raw.step;
    return spans(v.map((x) => x > 0), step).flatMap((s) => {
      const part = this.#cut(v, s.from, s.to);
      // One step of 10 ms holds only a few waves: look at 50 ms at a time.
      const pitch = part.map((_, i) => mean(part.slice(Math.max(0, i - 2), i + 3)));
      const out: (Span & { hz: number })[] = [];
      let first = 0;
      for (let i = 1; i <= part.length; i++) {
        if (i < part.length && Math.abs(pitch[i] - pitch[Math.max(first, i - 4)]) < 0.07 * pitch[i]) continue;
        // The change itself takes a few steps; it is no tone.
        if (i - first >= 8) out.push({ from: s.from + first * step, to: s.from + i * step, hz: mean(part.slice(first + 2, i - 2)) });
        first = i;
      }
      return out;
    });
  }
  /** Part of the time a buzzer sounded. */
  sounding(id: string, from: number, to: number): number {
    return mean(this.#cut(this.raw.tone[id], from, to).map((hz) => Number(hz > 0)));
  }
  /** How often a buzzer began to sound. */
  beeps(id: string, from: number, to: number): number {
    return this.#cut(this.raw.tone[id], from, to).filter((hz, i, v) => hz > 0 && !(v[i - 1] > 0)).length;
  }
  /** Angle at each step (degrees); it goes on past a full turn. */
  angles(id: string): number[] {
    let whole = 0;
    let was: number | undefined;
    return (this.raw.turn[id] ?? []).map((a) => {
      if (was !== undefined) whole -= 360 * Math.round((a - was) / 360);
      was = a;
      return a + whole;
    });
  }
  angle(id: string, ms: number): number {
    return this.angles(id)[Math.round(ms / this.raw.step)] ?? NaN;
  }
  /** The pictures of a display, each with the time it appeared. */
  pictures(id: string): { at: number; picture: Picture }[] {
    return (this.raw.screen[id] ?? []).map(([at, data]) => ({ at, picture: new Picture(data) }));
  }
  picture(id: string, ms: number): Picture | null {
    const data = this.raw.screen[id]?.filter(([at]) => at <= ms).at(-1)?.[1];
    return data ? new Picture(data) : null;
  }
  /** NeoPixel colours at a time, each [red, green, blue]. */
  colors(id: string, ms: number): number[][] {
    const leds = this.raw.pixels[id]?.filter(([at]) => at <= ms).at(-1)?.[1] ?? [];
    return leds.map((c) => [c >> 16, (c >> 8) & 255, c & 255]);
  }
  /** Mean speed of a motor (rpm). */
  rpm(id: string, from: number, to: number): number {
    return mean(this.#cut(this.raw.rpm[id], from, to));
  }
  /** What the phone's Bluetooth app got: read or notified, the bytes and as text. */
  heard(from = 0, to = Infinity): { at: number; how: string; hex: string; text: string }[] {
    return this.raw.net.ble
      .filter(([at]) => at >= from && at < to)
      .map(([at, how, hex]) => ({ at, how, hex, text: new TextDecoder().decode(Uint8Array.from(hex.match(/../g) ?? [], (x) => parseInt(x, 16))) }));
  }
  /** The board's answer to what the phone's browser asked at `at`. */
  answer(at: number) {
    return this.raw.net.web.find((w) => Math.abs(w.at - at) < 200);
  }
  /** Numbers printed, one per line that has any: the last of the line. */
  numbers(from = 0, to = Infinity): number[] {
    return this.lines
      .filter((l) => l.at >= from && l.at < to)
      .flatMap((l) => /-?\d+(?:\.\d+)?(?!.*\d)/.exec(l.text)?.[0] ?? [])
      .map(Number);
  }
}

/** A 128 × 64 picture. */
export class Picture {
  #bytes: string;
  constructor(data: string) {
    this.#bytes = atob(data);
  }
  lit(x: number, y: number): boolean {
    return ((this.#bytes.charCodeAt(y * 16 + (x >> 3)) >> (7 - (x & 7))) & 1) === 1;
  }
  /** How many rows of a band are lit in each column. */
  columns(top = 0, bottom = 64): number[] {
    return Array.from({ length: 128 }, (_, x) => {
      let n = 0;
      for (let y = top; y < bottom; y++) n += Number(this.lit(x, y));
      return n;
    });
  }
}

export const mean = (v: number[]) => v.reduce((a, b) => a + b, 0) / Math.max(1, v.length);

function spans(on: boolean[], step: number): Span[] {
  const out: Span[] = [];
  on.forEach((x, i) => {
    if (x && !on[i - 1]) out.push({ from: i * step, to: i * step });
    if (x) out.at(-1)!.to = (i + 1) * step;
  });
  return out;
}
