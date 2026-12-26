// What the exercises are made of, and the questions most of them ask.
import type { Script } from "../../../host/judge.mjs";
import { t } from "../i18n";
import type { Rec, Span } from "./record";

export interface Check {
  label: string;
  /** What went wrong, or null. */
  test: (r: Rec) => string | null;
}

export interface Lesson {
  /** `ch05-1`: chapter and number. */
  id: string;
  title: string;
  goal: string;
  hints: string[];
  /** Of `book/circuits.ts`. */
  circuit: string;
  code: string;
  /** How long the program is watched. */
  seconds: number;
  script: Script;
  /** Parts the checks look at. */
  needs?: string[];
  checks: Check[];
}

export const s = (ms: number) => (ms / 1000).toFixed(2).replace(/\.?0+$/, "");
export const long = (p: Span) => p.to - p.from;
export const press = (at: number, ms = 150) => ({ at, press: "sw17", for: ms });

/** A blink's end must be seen: what still goes on when the recording stops has no length. */
export const whole = (r: Rec, id: string) => r.pulses(id).filter((p) => p.to < r.length);

export const never = (id: string) => t("{part|이/가} 한 번도 켜지지 않았습니다.", { part: id });

/** On (or off) all through each of the times. */
export function during(id: string, on: boolean, times: [number, number][]) {
  return (r: Rec) => {
    const bad = times.find(([from, to]) => !r.always(id, on, from, to));
    if (!bad) return null;
    const at = { part: id, from: s(bad[0]), to: s(bad[1]) };
    return on ? t("{from}~{to}초에 {part|이/가} 꺼져 있던 때가 있습니다.", at) : t("{from}~{to}초에 {part|이/가} 켜져 있던 때가 있습니다.", at);
  };
}

export const START_PIN = "from machine import Pin\nimport time\n\n";
export const LED_BUTTON = `${START_PIN}led = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n`;
export const here = `# ${t("여기부터 써 보세요")}\n`;

/** What differs from the numbers printed between two times: all of them must fit. */
export function printed(want: number, from: number, to: number, off: number) {
  return (r: Rec) => {
    const v = r.numbers(from, to);
    if (!v.length) return t("{from}~{to}초에 출력한 숫자가 없습니다.", { from: s(from), to: s(to) });
    const bad = v.find((n) => Math.abs(n - want) > off);
    return bad === undefined ? null : t("맞는 값은 {want}인데 {n|이/가} 나왔습니다.", { want, n: bad });
  };
}

/** The first thing that is wrong. */
export const first = (...tests: ((r: Rec) => string | null)[]) => (r: Rec) => {
  for (const f of tests) {
    const problem = f(r);
    if (problem) return problem;
  }
  return null;
};

/** The program must be written with something. */
export const uses = (what: RegExp, say: string) => (r: Rec) => (what.test(r.source.replace(/#.*/g, "")) ? null : say);
