// Exercises for the textbook's chapters. Each has a goal, a circuit and a few
// lines to start from; "check" runs the student's program with `script`
// (host/judge.mjs) and asks the recording the questions in `checks`. The
// answers, and wrong ones that must fail, are in test/lessons.test.ts.
import { circuit } from "../book/circuits";
import { t } from "../i18n";
import { BASICS } from "./basics";
import { s, type Lesson } from "./common";
import { DEVICES } from "./devices";
import type { Rec } from "./record";

export type { Lesson } from "./common";
export const chapterOf = (id: string) => id.split("-")[0];
export const LESSONS: Lesson[] = [...BASICS, ...DEVICES];
export const LESSON_BY_ID: Record<string, Lesson> = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

/** What the check did to the board, in words. */
export function story(lesson: Lesson): string[] {
  const parts = circuit(lesson.circuit).parts;
  const what = (id: string, prop: string) => {
    if (prop === "temp" && parts.find((p) => p.id === id)?.kind === "pico-2-w") return t("칩 온도");
    return { position: t("가변저항"), lux: t("빛(lux)"), temp: t("온도(°C)"), humidity: t("습도(%)"), distance: t("거리(cm)") }[prop] ?? prop;
  };
  return lesson.script.map((x) => {
    if ("lit" in x) return t("{part|이/가} 켜지고 {ms} ms 뒤에 버튼 누름", { part: x.lit, ms: x.after });
    const at = s(x.at);
    if ("press" in x) return t("{at}초: 버튼을 {n}초 누름", { at, n: s(x.for) });
    if ("type" in x) return t("{at}초: {text} 입력", { at, text: x.type.trim() });
    if ("restart" in x) return t("{at}초: 전원을 껐다가 {n}초 뒤에 켬", { at, n: s(x.restart) });
    const [id, prop, value] = x.set;
    const set = { what: what(id, prop), value: prop === "position" ? `${Math.round(Number(value) * 100)}%` : value };
    return x.at < 100 ? t("처음: {what} {value}", set) : t("{at}초: {what} {value}", { at, ...set });
  });
}

export interface Result {
  label: string;
  problem: string | null;
}

/** What the page shows after a check: each goal, and first whatever kept the program from running. */
export function grade(lesson: Lesson, r: Rec): Result[] {
  const first: Result[] = [];
  if (r.error) first.push({ label: t("오류 없이 돈다"), problem: r.error });
  const lost = (lesson.needs ?? []).filter((id) => !r.has(id));
  if (lost.length) first.push({ label: t("회로에 필요한 부품이 있다"), problem: t("없는 부품: {list}", { list: lost.join(", ") }) });
  return [...first, ...lesson.checks.map((c) => ({ label: c.label, problem: c.test(r) }))];
}
