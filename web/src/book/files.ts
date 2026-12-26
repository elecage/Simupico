// The textbook's programs and library, and what goes onto the board.
import type { Project, SourceFile } from "../editor/model";
import type { BoardFile } from "../sim/protocol";
import { t, tr } from "../i18n";
import { circuit } from "./circuits";
import CHAPTERS from "./chapters.json";

export interface Program {
  entry: string;
  title: string;
  /** Folder of an application (`envmon_app`). */
  app?: string;
  /** Text files it needs: path in the chapter's folder, path on the board. */
  text: [string, string][];
  /** Other files: path below `examples/`, path on the board. */
  data: [string, string][];
  /** What the simulator does not have yet. */
  needs?: "wifi" | "ble" | "pio" | "thread" | "viper";
}

export interface Chapter {
  id: string;
  dir: string;
  programs: Program[];
}

export const chapterTitle = (id: string): string => tr((CHAPTERS as string[][]).find((c) => c[0] === id)?.[1] ?? id);
/** Chapters whose circuit is wired up already ("bare": needs none, or parts that are not there yet). */
const wiring = (id: string): string => (CHAPTERS as string[][]).find((c) => c[0] === id)?.[2] ?? "bare";
export const wired = (id: string) => wiring(id) !== "bare";
/** Chapters that only use the board itself. */
export const boardOnly = (id: string) => ["ch01", "ch02", "ch03", "ch23", "ch29", "ch37"].includes(id);

/** Programs that need another circuit than their chapter's. */
const OWN_CIRCUIT: Record<string, string> = {
  "ch04_threshold.py": "threshold",
  "ch13_loopback.py": "loopback",
};

/** The circuit a program is opened with. */
export const programCircuit = (chapter: Chapter, program: Program) => circuit(OWN_CIRCUIT[program.entry] ?? wiring(chapter.id));

/** Programs whose wiring differs from their chapter's circuit: the reader changes it as the book tells. */
const OTHER_WIRING =
  /^ch(05_transistor_switch|06_external_pulldown|10_(battery|calibrate)|11_gps\w*|13_tc_\w+|14_(tft|oled_spi)|15_two_sensors|19_(a4988_basic|microstep|homing|accel_compare))\.py$/;
/** Parts that are not there yet. */
const NO_PART = /^(ch16_ir_\w+|ch14_sh1106)\.py$/;
export const ownWiring = (p: Program): "wiring" | "part" | undefined =>
  p.app ? undefined : NO_PART.test(p.entry) ? "part" : OTHER_WIRING.test(p.entry) ? "wiring" : undefined;

const BASE = `${import.meta.env.BASE_URL}book/`;

async function get(url: string): Promise<Response> {
  const r = await fetch(BASE + url);
  if (!r.ok) throw new Error(t("{file|을/를} 내려받지 못했습니다.", { file: url.split("/").at(-1)! }));
  return r;
}

const once = <T,>(load: () => Promise<T>) => {
  let p: Promise<T> | undefined;
  return () => (p ??= load().catch((e) => ((p = undefined), Promise.reject(e))));
};

export const bookIndex = once(async () => (await get("index.json")).json() as Promise<Chapter[]>);
export const bookLib = once(async () => (await get("lib.json")).json() as Promise<Record<string, string>>);

/** A textbook program with its chapter's circuit. */
export async function openProgram(chapter: Chapter, program: Program): Promise<Project> {
  const url = (f: string) => `examples/${chapter.dir}/${f}`;
  const files = await Promise.all(
    program.text.map(async ([from, path]): Promise<SourceFile> => ({ path, text: await (await get(url(from))).text() })),
  );
  // The program itself first.
  files.sort((a, b) => Number(b.path === program.entry) - Number(a.path === program.entry));
  return {
    ...programCircuit(chapter, program),
    files,
    entry: program.entry,
    from: { chapter: chapter.id, title: program.title },
    ...(program.data.length ? { assets: program.data.map(([from, path]) => ({ url: `examples/${from}`, path })) } : {}),
  };
}

/** A file of the textbook program as it was before the student changed it. */
export async function originalText(project: Project, path: string): Promise<string | null> {
  const chapter = (await bookIndex()).find((c) => c.id === project.from?.chapter);
  const program = chapter?.programs.find((p) => p.entry === project.entry && p.title === project.from?.title);
  const file = program?.text.find(([, to]) => to === path);
  return chapter && file ? (await get(`examples/${chapter.dir}/${file[0]}`)).text() : null;
}

const NEW_PROGRAM = `from machine import Pin
import time

led = Pin("LED", Pin.OUT)      # ${t("보드에 있는 LED")}

while True:
    led.toggle()
    time.sleep(0.5)
`;

export const newProject = (): Project => ({ ...circuit("bare"), files: [{ path: "main.py", text: NEW_PROGRAM }], entry: "main.py" });

const encoder = new TextEncoder();
const assets = new Map<string, ArrayBuffer>();

/** Everything copied to the board before the program runs: the library, data files, the project's own. */
export async function boardFiles(project: Project): Promise<BoardFile[]> {
  const files = new Map<string, Uint8Array<ArrayBuffer>>();
  for (const [path, text] of Object.entries(await bookLib())) files.set(path, encoder.encode(text));
  for (const { url, path } of project.assets ?? []) {
    let data = assets.get(url);
    if (!data) assets.set(url, (data = await (await get(url)).arrayBuffer()));
    files.set(path, new Uint8Array(data.slice(0)));
  }
  for (const { path, text } of project.files) files.set(path, encoder.encode(text));
  return [...files].map(([path, data]) => ({ path: `/${path}`, data }));
}
