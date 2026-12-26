// Project files: what is written can be read, what is broken is refused or left out.
import { test } from "node:test";
import assert from "node:assert/strict";
import { load } from "./load.ts";

const { parse, serialize, goodPath, circuit } = await load(`
export { parse, serialize, goodPath } from "/src/editor/store.ts";
export { circuit } from "/src/book/circuits.ts";`);

const project = { id: "x", name: "버튼", edited: 1, ...circuit("button"), files: [{ path: "main.py", text: "print('안녕')\n" }], entry: "main.py" };

test("a saved project opens the same", () => {
  const { id, edited, ...back } = parse(serialize(project));
  const { id: _i, edited: _e, ...before } = project;
  assert.deepEqual(back, before);
  assert.notEqual(id, "x");
  assert.ok(edited > 0);
});

test("other files are refused", () => {
  for (const s of ["", "[]", "{}", '{"format":"simucleo-project"}', '{"format":"simupico-project","version":99}']) assert.throws(() => parse(s));
});

test("what does not fit is left out", () => {
  const j = JSON.parse(serialize(project));
  j.parts.push({ id: "z", kind: "no-such-part", x: 0, y: 0 }, null);
  j.wires.push({ id: "bad", a: { part: "z", pin: "1" }, b: { part: "pico", pin: "GP0" } }, { id: "bad2" });
  j.files.push({ path: "../../etc/passwd", text: "" }, { path: "/abs.py", text: "" });
  j.assets = [{ url: "https://example.com/x", path: "x.bin" }, { url: "examples/../../x", path: "x.bin" }];
  const back = parse(JSON.stringify(j));
  assert.equal(back.parts.length, project.parts.length);
  assert.equal(back.wires.length, project.wires.length);
  assert.deepEqual(back.files.map((f: { path: string }) => f.path), ["main.py"]);
  assert.equal(back.assets, undefined);
});

test("paths on the board", () => {
  for (const p of ["main.py", "lib/버튼.py", "a/b/c.json"]) assert.ok(goodPath(p), p);
  for (const p of ["", "/main.py", "a//b", "../x", "a/../b", "a b.py"]) assert.ok(!goodPath(p), p);
});
