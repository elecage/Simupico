// node video/check.mjs: every module, class and function a program uses must be
// explained in that video or in an earlier one, and each only once.
import fs from "node:fs";
import { sentences, unread } from "./words.mjs";

/** Plain Python, chapter 3 of the book. */
const PYTHON = new Set(["print", "range", "len", "int", "float", "str", "bytes", "list", "dict", "set", "tuple", "bool", "min", "max", "sum", "abs", "round", "sorted", "enumerate", "zip", "open", "input", "append", "format", "self", "super", "isinstance", "Exception"]);

/** Modules, imported names, attributes and calls; not what the program defines itself. */
export function namesIn(code) {
  const plain = code.replace(/("""|''')[\s\S]*?\1|"(?:\\.|[^"\\\n])*"|'(?:\\.|[^'\\\n])*'|#.*/g, '""');
  const own = new Set([...plain.matchAll(/\b(?:def|class|as)\s+(\w+)|^\s*(\w+)\s*=/gm)].map((m) => m[1] ?? m[2]));
  const used = [];
  for (const m of plain.matchAll(/^\s*from\s+(\w+)\s+import\s+(.+)|^\s*import\s+(.+)/gm)) used.push(...`${m[1] ?? ""},${m[2] ?? m[3]}`.split(",").map((x) => x.trim().split(/\s+as\s+/)[0]));
  for (const m of plain.matchAll(/\.([A-Za-z_]\w*)|\b([A-Za-z_]\w*)\s*\(/g)) used.push(m[1] ?? m[2]);
  return [...new Set(used)].filter((x) => x && !own.has(x) && !PYTHON.has(x) && !/^(if|while|for|in|and|or|not|return|print|except|elif|with|yield|await|lambda)$/.test(x));
}

/** What is wrong with the scripts, in the order of the chapters. */
export async function problems() {
  const files = fs.readdirSync(new URL("scripts/", import.meta.url)).filter((f) => f.endsWith(".mjs")).sort((a, b) => (a === "guide.mjs" ? -1 : b === "guide.mjs" ? 1 : a.localeCompare(b)));
  const taught = new Map();
  const wrong = [];
  for (const f of files) {
    const s = (await import(`./scripts/${f}`)).default;
    const cards = s.steps.flatMap((x) => (x.card ? [x.card.code, ...(x.card.lines ?? [])] : [])).join("\n");
    for (const n of s.teaches ?? []) {
      if (taught.has(n)) wrong.push(`${f}: ${n} was explained in ${taught.get(n)}`);
      if (!new RegExp(`\\b${n}\\b`).test(cards)) wrong.push(`${f}: no card explains ${n}`);
      taught.set(n, f);
    }
    for (const n of namesIn(s.code ?? "")) if (!taught.has(n)) wrong.push(`${f}: ${n} is not explained`);
    for (const x of s.steps) for (const t of x.say ? sentences(x.say) : []) if (unread(t).length) wrong.push(`${f}: how is ${unread(t)} read? ${t}`);
  }
  return wrong;
}

if (import.meta.filename === process.argv[1]) {
  const wrong = await problems();
  console.log(wrong.join("\n") || "every name is explained where it first appears");
  process.exitCode = wrong.length ? 1 : 0;
}
