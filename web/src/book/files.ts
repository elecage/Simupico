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
  needs?: "viper";
}

export interface Chapter {
  id: string;
  dir: string;
  programs: Program[];
}

export const chapterTitle = (id: string): string => tr((CHAPTERS as string[][]).find((c) => c[0] === id)?.[1] ?? id);
/** Chapters whose circuit is wired up already ("bare": needs none). */
const wiring = (id: string): string => (CHAPTERS as string[][]).find((c) => c[0] === id)?.[2] ?? "bare";
export const wired = (id: string) => wiring(id) !== "bare";
/** Chapters that only use the board itself. */
export const boardOnly = (id: string) => ["ch01", "ch02", "ch03", "ch23", "ch29", "ch37"].includes(id);

/** Programs that need another circuit than their chapter's. */
const OWN_CIRCUIT: Record<string, string> = {
  "ch04_threshold.py": "threshold",
  "ch11_gps.py": "gps",
  "ch11_gps_raw.py": "gps",
  "ch13_loopback.py": "loopback",
  "ch13_tc_basic.py": "thermo",
  "ch13_tc_logger.py": "thermo",
  "ch13_tc_raw.py": "thermo",
  "ch14_oled_spi.py": "oled_spi",
  "ch14_sh1106.py": "sh1106",
  "ch14_tft.py": "tft",
  "ch15_two_sensors.py": "two_sensors",
  "ch16_ir_basic.py": "infrared",
  "ch16_ir_bus_speed.py": "infrared",
  "ch16_ir_steps.py": "infrared",
  "ch16_ir_thermometer.py": "infrared",
  "ch17_continuous.py": "continuous",
  "ch19_a4988_basic.py": "driver",
  "ch19_accel_compare.py": "driver",
  "ch19_homing.py": "homing",
  "ch19_microstep.py": "driver",
  "ch45_trigger.py": "scope_slow",
};

/** The circuit a program is opened with. */
/** Programs the book runs from Thonny, which has set the board's clock. */
const FROM_THONNY = /^ch(12_rtc_set|46_\w+)\.py$/;

export function programCircuit(chapter: Chapter, program: Program): ReturnType<typeof circuit> {
  const c = circuit(OWN_CIRCUIT[program.entry] ?? wiring(chapter.id));
  if (!FROM_THONNY.test(program.entry)) return c;
  return { ...c, parts: c.parts.map((p) => (p.kind === "pico-2-w" ? { ...p, props: { ...p.props, clock: "Thonny" } } : p)) };
}

/** Programs whose wiring differs from their chapter's circuit: the reader changes it as the book tells. */
const OTHER_WIRING = /^ch(05_transistor_switch|06_external_pulldown|10_(battery|calibrate))\.py$/;
export const ownWiring = (p: Program): boolean => !p.app && OTHER_WIRING.test(p.entry);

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
/** What mip can install: package, path in /lib, source. */
export const packages = once(async () => (await get("packages.json")).json() as Promise<Record<string, Record<string, string>>>);

/** Files of this folder are not on the board: they are what the PC hands out in chapter 28. */
export const RELEASE = "release/";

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
  const installs = project.files.some((f) => /\bmip\.install\(/.test(f.text));
  for (const [path, text] of Object.entries(await bookLib())) {
    // Not there yet for a program that installs it itself.
    if (!(installs && path.startsWith("lib/umqtt/"))) files.set(path, encoder.encode(text));
  }
  for (const { url, path } of project.assets ?? []) {
    let data = assets.get(url);
    if (!data) assets.set(url, (data = await (await get(url)).arrayBuffer()));
    files.set(path, new Uint8Array(data.slice(0)));
  }
  for (const { path, text } of project.files) if (!path.startsWith(RELEASE)) files.set(path, encoder.encode(text));
  const entry = project.files.find((f) => f.path === project.entry);
  // "Save it as main.py": then it also starts again after a reset or deep sleep.
  if (entry && !files.has("main.py") && /main\.py로 저장/.test(entry.text.split("\n", 3).join("\n"))) files.set("main.py", encoder.encode(entry.text));
  return [...files].map(([path, data]) => ({ path: `/${path}`, data }));
}
