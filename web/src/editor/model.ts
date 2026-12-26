import { PART_BY_KIND } from "../parts";

export interface PinRef {
  part: string;
  pin: string;
}

export interface PlacedPart {
  id: string;
  kind: string;
  /** Origin in grid steps. */
  x: number;
  y: number;
  props: Record<string, string | number>;
}

/** A point in grid units. */
export interface Point {
  x: number;
  y: number;
}

export interface WireModel {
  id: string;
  a: PinRef;
  b: PinRef;
  color: string;
  /** Bend points between `a` and `b`, in grid units. */
  points?: Point[];
}

/** A text file of the project, by its path on the board (`lib/button.py`). */
export interface SourceFile {
  path: string;
  text: string;
}

export interface Project {
  parts: PlacedPart[];
  wires: WireModel[];
  /** The program and the other files copied to the board before it runs. */
  files: SourceFile[];
  /** The file that runs. */
  entry: string;
  /** Data files of the textbook's program, by URL below `book/` and path on the board. */
  assets?: { url: string; path: string }[];
  /** The textbook program it began as. */
  from?: { chapter: string; title: string };
  /** The exercise it answers (`lessons/lessons.ts`). */
  lesson?: string;
}

/** The circuit as the Rust core sees it (`simupico_circuit::netlist::Circuit`). */
export interface CircuitJson {
  parts: { id: string; kind: string; props?: Record<string, string | number> }[];
  wires: { a: PinRef; b: PinRef }[];
}

export const pinKey = (p: PinRef) => `${p.part}:${p.pin}`;

/** Pins by id, per part kind (a breadboard has 400: no linear search per wire end and frame). */
const pinIndex = new Map<string, Map<string, { x: number; y: number }>>();

export function pinPosition(part: PlacedPart, pinId: string): { x: number; y: number } | undefined {
  let pins = pinIndex.get(part.kind);
  if (!pins) {
    pins = new Map((PART_BY_KIND[part.kind]?.pins ?? []).map((p) => [p.id, p]));
    if (PART_BY_KIND[part.kind]) pinIndex.set(part.kind, pins);
  }
  const pin = pins.get(pinId);
  return pin && { x: part.x + pin.x, y: part.y + pin.y };
}

/**
 * Export the project for the simulator.
 *
 * Besides drawn wires, two pins of different parts that sit on the same grid
 * point are connected — that is how a lead "plugs into" a breadboard hole or
 * a jumper lands on a header, just like on a real bench.
 */
export function toCircuit(project: Pick<Project, "parts" | "wires">): CircuitJson {
  // Never hand the simulator a wire to a part that no longer exists.
  const ids = new Set(project.parts.map((p) => p.id));
  const wires = project.wires.filter(({ a, b }) => ids.has(a.part) && ids.has(b.part)).map(({ a, b }) => ({ a, b }));
  const byPoint = new Map<string, PinRef[]>();
  for (const part of project.parts) {
    const def = PART_BY_KIND[part.kind];
    if (!def) continue;
    for (const pin of def.pins) {
      const key = `${part.x + pin.x},${part.y + pin.y}`;
      const list = byPoint.get(key) ?? [];
      list.push({ part: part.id, pin: pin.id });
      byPoint.set(key, list);
    }
  }
  for (const pins of byPoint.values()) {
    for (let i = 1; i < pins.length; i++) {
      if (pins[i].part !== pins[0].part) wires.push({ a: pins[0], b: pins[i] });
    }
  }
  return { parts: project.parts.map(({ id, kind, props }) => ({ id, kind, props })), wires };
}

export function newId(prefix: string, taken: Set<string>): string {
  let n = 1;
  while (taken.has(`${prefix}${n}`)) n++;
  return `${prefix}${n}`;
}
