// Runs answers to the exercises and says which checks they fail.
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import { judge } from "../../host/judge.mjs";
import { Lab } from "../../host/net/lab.mjs";
import { Board, createSimupico } from "../../tests/headless.mjs";
import { load } from "./load.ts";

export const { LESSONS, grade, Rec, circuit, CIRCUITS, toCircuit, busCatalog, boardSignals, PART_BY_KIND, chapterOf, wired } = await load(`
export { LESSONS, grade, chapterOf } from "/src/lessons/lessons.ts";
export { Rec } from "/src/lessons/record.ts";
export { circuit, CIRCUITS } from "/src/book/circuits.ts";
export { wired } from "/src/book/files.ts";
export { toCircuit } from "/src/editor/model.ts";
export { busCatalog, boardSignals, PART_BY_KIND } from "/src/parts/index.ts";
`);

export const CODE = (id: string): string => LESSONS.find((l: { id: string }) => l.id === id).code;

/** The program an exercise starts with, with something put in another's place. */
export function change(id: string, ...pairs: [string | RegExp, string][]): string {
  let code = CODE(id);
  for (const [a, b] of pairs) {
    assert.ok(typeof a === "string" ? code.includes(a) : a.test(code), `${id}: ${a}`);
    code = code.replace(a, () => b);
  }
  return code;
}

export type Edit = (c: { parts: { id: string; props: Record<string, string | number> }[] }) => void;

/** What the page puts into /lib (`npm run build` collects it). */
const LIB = Object.entries(JSON.parse(fs.readFileSync(new URL("../public/book/lib.json", import.meta.url), "utf8")) as Record<string, string>);

const SECRETS = fs.readFileSync(new URL("../board/secrets.py", import.meta.url), "utf8");

/** A program, or a program and its modules. */
export type Code = string | Record<string, string>;

/** Labels of the checks that fail, with what they say. */
async function failed(id: string, code: Code, edit: Edit = () => {}): Promise<string[]> {
  const lesson = LESSONS.find((l: { id: string }) => l.id === id);
  const c = toCircuit(circuit(lesson.circuit));
  edit(c);
  const own = { ...(lesson.secrets && { "secrets.py": SECRETS }), ...(typeof code === "string" ? { "main.py": code } : code) };
  const recording = await judge(createSimupico, new Board(), new Lab({ wall: 1.78e9 }), {
    files: [...LIB, ...Object.entries(own)].map(([path, text]) => ({ path: `/${path}`, data: new TextEncoder().encode(text) })),
    program: "main.py",
    circuit: JSON.stringify(c),
    catalog: JSON.stringify(busCatalog()),
    signals: JSON.stringify(boardSignals()),
    seconds: lesson.seconds,
    script: lesson.script,
  });
  return grade(lesson, new Rec(recording, Object.values(own).join("\n"))).filter((r: { problem: string | null }) => r.problem).map((r: { label: string; problem: string }) => `${r.label}: ${r.problem}`);
}

export interface Case {
  right: [Code, Edit?][];
  /** Program, what the failing check says, circuit. */
  wrong: [Code, RegExp, Edit?][];
}

/** The program an exercise starts with fails, right answers pass, and each mistake is told as expected. */
export function tryAll(cases: Record<string, Case>) {
  for (const [id, { right, wrong }] of Object.entries(cases)) {
    test(`exercise ${id}`, async () => {
      const lesson = LESSONS.find((l: { id: string }) => l.id === id);
      assert.notDeepEqual(await failed(id, lesson.code), [], "passes without the student's work");
      for (const [code, edit] of right) assert.deepEqual(await failed(id, code, edit), [], JSON.stringify(code));
      for (const [code, says, edit] of wrong) assert.match((await failed(id, code, edit)).join("\n") || "(passes)", says, JSON.stringify(code));
    });
  }
}
