// node video/circuit.mjs ch04-2 [...]: what a script needs to know
// of an exercise: its text and program, the parts with their holes, the wires with their
// bends (in breadboard steps from the first pin, as Studio.wire() takes them).
import { LESSONS, PART_BY_KIND, circuit } from "../web/test/answers.ts";

for (const id of process.argv.slice(2)) {
  const l = LESSONS.find((x) => x.id === id);
  if (!l) throw new Error(`no exercise ${id}`);
  const c = circuit(l.circuit);
  const bb = c.parts.find((p) => p.kind.startsWith("breadboard"));
  const pins = (p) => PART_BY_KIND[p.kind].pins.map((q) => ({ id: q.id, x: p.x + q.x, y: p.y + q.y }));
  const holes = new Map(pins(bb).map((q) => [`${q.x},${q.y}`, q.id]));
  const place = (end) => pins(c.parts.find((p) => p.id === end.part)).find((q) => q.id === end.pin);
  const name = (end) => (end.part === bb.id ? end.pin : `${end.part}.${end.pin}`);
  console.log(`== ${id} ${l.title}\n${l.goal}\n${l.hints.map((h) => `- ${h}`).join("\n")}\nchecks: ${l.checks.map((k) => k.label).join(" / ")}\n\n${l.code}`);
  for (const p of c.parts) {
    if (p === bb || p.kind === "pico-2-w") continue;
    console.log(`part ${p.id}: "${PART_BY_KIND[p.kind].name}" ${JSON.stringify(p.props)} ${pins(p).map((q) => `${q.id}→${holes.get(`${q.x},${q.y}`) ?? "(not in a hole)"}`).join(" ")}`);
  }
  for (const w of c.wires) {
    const o = place(w.a);
    console.log(`wire ${name(w.a)} – ${name(w.b)} ${w.color} ${JSON.stringify((w.points ?? []).map((p) => [p.x - o.x, p.y - o.y]))}`);
  }
  console.log("");
}
process.exit(0);
