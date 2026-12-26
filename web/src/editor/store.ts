// Projects as files and in the browser: the open one is saved after every
// edit, and each one the student changed stays in "my projects".
import { t } from "../i18n";
import { PART_BY_KIND } from "../parts";
import type { Project } from "./model";

export interface Saved extends Project {
  /** Which project in this browser. */
  id: string;
  name: string;
  /** Last change (Unix ms); 0: never edited. */
  edited: number;
}

const FORMAT = "simupico-project";
const VERSION = 1;

export const serialize = ({ id: _id, edited: _edited, ...project }: Saved): string =>
  `${JSON.stringify({ format: FORMAT, version: VERSION, ...project }, null, 1)}\n`;

type Json = Record<string, unknown>;
const isObject = (x: unknown): x is Json => typeof x === "object" && x !== null && !Array.isArray(x);
const list = (x: unknown): Json[] => (Array.isArray(x) ? x.filter(isObject) : []);
const text = (x: unknown): string => (typeof x === "string" ? x : "");
const number = (x: unknown): number => (typeof x === "number" && Number.isFinite(x) ? x : 0);

/** A path a program may have on the board. */
export const goodPath = (p: string) => /^[\w가-힣.-]+(\/[\w가-힣.-]+)*$/.test(p) && !p.split("/").includes("..");

/** Reads a project file; parts this version does not know are left out. */
export function parse(source: string): Saved {
  let j: unknown;
  try {
    j = JSON.parse(source);
  } catch {
    throw new Error(t("프로젝트 파일이 아닙니다."));
  }
  if (!isObject(j) || j.format !== FORMAT) throw new Error(t("프로젝트 파일이 아닙니다."));
  if (number(j.version) > VERSION) throw new Error(t("더 새로운 판에서 만든 파일입니다. 페이지를 새로 고쳐 보세요."));
  const parts = list(j.parts)
    .filter((p) => PART_BY_KIND[text(p.kind)] && text(p.id))
    .map((p) => ({
      id: text(p.id),
      kind: text(p.kind),
      x: Math.round(number(p.x)),
      y: Math.round(number(p.y)),
      props: {
        ...PART_BY_KIND[text(p.kind)].props,
        ...Object.fromEntries(Object.entries(isObject(p.props) ? p.props : {}).filter(([, v]) => typeof v === "string" || typeof v === "number")),
      } as Record<string, string | number>,
    }));
  const pin = (x: unknown) => {
    const r = isObject(x) ? { part: text(x.part), pin: text(x.pin) } : { part: "", pin: "" };
    const kind = parts.find((p) => p.id === r.part)?.kind;
    return kind && PART_BY_KIND[kind].pins.some((q) => q.id === r.pin) ? r : null;
  };
  const wires = list(j.wires).flatMap((w) => {
    const [a, b] = [pin(w.a), pin(w.b)];
    const points = list(w.points).map((p) => ({ x: number(p.x), y: number(p.y) }));
    return a && b ? [{ id: text(w.id), a, b, color: /^#[0-9a-f]{6}$/i.test(text(w.color)) ? text(w.color) : "#212121", ...(points.length ? { points } : {}) }] : [];
  });
  const files = list(j.files).filter((f) => goodPath(text(f.path))).map((f) => ({ path: text(f.path), text: text(f.text) }));
  if (!files.length) files.push({ path: "main.py", text: "" });
  const assets = list(j.assets)
    .map((a) => ({ url: text(a.url), path: text(a.path) }))
    .filter((a) => goodPath(a.url) && a.url.startsWith("examples/") && goodPath(a.path));
  const from = isObject(j.from) ? { chapter: text(j.from.chapter), title: text(j.from.title) } : undefined;
  return {
    id: newProjectId(),
    name: text(j.name) || t("이름 없는 프로젝트"),
    edited: Date.now(),
    parts,
    wires,
    files,
    entry: files.some((f) => f.path === j.entry) ? text(j.entry) : files[0].path,
    ...(assets.length ? { assets } : {}),
    ...(from ? { from } : {}),
    ...(/^ch\d\d-\d+$/.test(text(j.lesson)) ? { lesson: text(j.lesson) } : {}),
  };
}

export const newProjectId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

export function download(filename: string, data: Blob): void {
  const a = document.createElement("a");
  a.href = URL.createObjectURL(data);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 10_000);
}

// ---------------------------------------------------------------- browser

const DB = "simupico";
const STORE = "kv";
const LAST = "last";
const MINE = "mine:";

async function withStore<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T | undefined> {
  try {
    const db = await new Promise<IDBDatabase>((resolve, reject) => {
      const req = indexedDB.open(DB, 1);
      req.onupgradeneeded = () => req.result.createObjectStore(STORE);
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    try {
      return await new Promise<T>((resolve, reject) => {
        const tx = db.transaction(STORE, mode);
        const req = f(tx.objectStore(STORE));
        tx.oncomplete = () => resolve(req.result);
        tx.onerror = tx.onabort = () => reject(tx.error);
      });
    } finally {
      db.close();
    }
  } catch {
    // Storage is blocked or full: the page works, but keeps nothing.
    return undefined;
  }
}

export async function saveInBrowser(p: Saved) {
  await withStore("readwrite", (s) => {
    if (p.edited) s.put(p, MINE + p.id);
    return s.put(p, LAST);
  });
}
export const lastProject = () => withStore<Saved | undefined>("readonly", (s) => s.get(LAST));
export const removeProject = (id: string) => withStore("readwrite", (s) => s.delete(MINE + id));
export async function myProjects(): Promise<Saved[]> {
  const all = (await withStore<Saved[]>("readonly", (s) => s.getAll(IDBKeyRange.bound(MINE, `${MINE}\uffff`)))) ?? [];
  return all.sort((a, b) => b.edited - a.edited);
}
