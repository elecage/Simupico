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
    const all = raw.out.map(([, s]) => s).join("");
    // What comes after the end is the prompt's.
    const end = all.search(/(^|\n)MicroPython v[\d.]+ on /);
    this.out = end < 0 ? all : all.slice(0, end);
    let left = this.out.length;
    let line = "";
    for (const [at, s] of raw.out) {
      for (const c of s.slice(0, Math.max(0, left))) {
        if (c === "\n") {
          this.lines.push({ at, text: line.trimEnd() });
          line = "";
        } else line += c;
      }
      left -= s.length;
    }
    if (line.trim()) this.lines.push({ at: raw.out.at(-1)![0], text: line.trimEnd() });
    const trace = this.out.lastIndexOf("Traceback");
    this.error = trace < 0 ? null : (this.lines.filter((l) => /^\w*(Error|Exception|Interrupt)\b/.test(l.text)).at(-1)?.text ?? "Traceback");
    this.length = (Object.values(raw.lit)[0] ?? Object.values(raw.tone)[0] ?? []).length * raw.step;
  }

  #cut(values: number[] = [], from: number, to: number) {
    return values.slice(Math.round(from / this.raw.step), Math.round(to / this.raw.step));
  }

  has(id: string) {
    return id in this.raw.lit;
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
  /** Numbers printed, one per line that has any: the last of the line. */
  numbers(from = 0, to = Infinity): number[] {
    return this.lines
      .filter((l) => l.at >= from && l.at < to)
      .flatMap((l) => /-?\d+(?:\.\d+)?(?!.*\d)/.exec(l.text)?.[0] ?? [])
      .map(Number);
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
