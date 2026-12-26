// Every Korean string the interface shows goes through t() and has an
// English translation.
//
// The source scan uses the TypeScript parser: a Korean string literal, JSX
// text or template literal is untranslated unless it is the (literal) first
// argument of t(). Comments and regular expressions are not looked at; a line
// that ends in `// i18n-ok` is skipped (Korean that is data, not interface).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, relative } from "node:path";
import { fileURLToPath } from "node:url";
import ts from "typescript";
import { EN, GROUPS } from "../src/i18n/en/index.ts";
import { detect, setLangForTest, t } from "../src/i18n/index.ts";

const here = dirname(fileURLToPath(import.meta.url));
const web = join(here, "..");
const HANGUL = /[가-힣ㄱ-ㆎ]/;

/** Files whose Korean is not interface text. */
const SKIP = new Set(["src/i18n/korean.ts"]);

function sources(dir: string, out: string[] = []): string[] {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    const rel = relative(web, p);
    if (rel === "src/i18n/en") continue;
    if (statSync(p).isDirectory()) sources(p, out);
    else if (/\.(ts|tsx)$/.test(name) && !name.endsWith(".d.ts") && !SKIP.has(rel)) out.push(p);
  }
  return out;
}

interface Found {
  file: string;
  line: number;
  text: string;
}

/** The untranslated Korean of a file, and the keys of its t() calls. */
export function scan(file: string): { untranslated: Found[]; keys: Found[] } {
  const code = readFileSync(file, "utf8");
  const sf = ts.createSourceFile(file, code, ts.ScriptTarget.Latest, true, file.endsWith(".tsx") ? ts.ScriptKind.TSX : ts.ScriptKind.TS);
  const lines = code.split("\n");
  const untranslated: Found[] = [];
  const keys: Found[] = [];
  const rel = relative(web, file);
  const at = (n: ts.Node, text: string): Found => ({ file: rel, line: sf.getLineAndCharacterOfPosition(n.getStart(sf)).line + 1, text });
  const ok = (n: ts.Node) => /\/\/\s*i18n-ok\b/.test(lines[sf.getLineAndCharacterOfPosition(n.getStart(sf)).line] ?? "");
  const isKey = (n: ts.Node) => {
    const p = n.parent;
    return !!p && ts.isCallExpression(p) && p.arguments[0] === n && ts.isIdentifier(p.expression) && p.expression.text === "t";
  };
  const visit = (n: ts.Node) => {
    if (ts.isStringLiteral(n) || ts.isNoSubstitutionTemplateLiteral(n)) {
      if (isKey(n)) {
        // t(ko, vars, "context"): the entry is "context::ko".
        const ctx = (n.parent as ts.CallExpression).arguments[2];
        keys.push(at(n, ctx && ts.isStringLiteral(ctx) ? `${ctx.text}::${n.text}` : n.text));
      }
      else if (HANGUL.test(n.text) && !ok(n)) untranslated.push(at(n, n.text));
    } else if (ts.isTemplateExpression(n)) {
      const text = [n.head.text, ...n.templateSpans.map((s) => s.literal.text)].join("${…}");
      if (HANGUL.test(text) && !ok(n)) untranslated.push(at(n, isKey(n) ? `t() key with \${}: ${text}` : text));
    } else if (ts.isJsxText(n)) {
      if (HANGUL.test(n.text) && !ok(n)) untranslated.push(at(n, n.text.trim()));
    }
    ts.forEachChild(n, visit);
  };
  visit(sf);
  return { untranslated, keys };
}

const FILES = sources(join(web, "src"));
const scanned = FILES.map(scan);

// (`{n#time/times}` is only the word: the number needs a `{n}` of its own.)
const placeholders = (s: string) =>
  [...s.replace(/^[\w-]+::/, "").matchAll(/\{(\w+)(?:\|[^{}]*)?\}/g)].map((m) => m[1]).filter((v, i, a) => a.indexOf(v) === i).sort();

test("i18n: no Korean interface text outside t()", () => {
  const all = scanned.flatMap((s) => s.untranslated);
  const byFile = new Map<string, number>();
  for (const f of all) byFile.set(f.file, (byFile.get(f.file) ?? 0) + 1);
  assert.equal(
    all.length,
    0,
    `${all.length} untranslated in ${byFile.size} files:\n` +
      [...byFile].map(([f, n]) => `  ${n} ${f}`).join("\n") +
      "\nfirst ones:\n" +
      all
        .slice(0, 30)
        .map((f) => `  ${f.file}:${f.line} ${f.text.slice(0, 80)}`)
        .join("\n"),
  );
});

test("i18n: every t() key has an English entry with the same placeholders", () => {
  const problems: string[] = [];
  for (const k of scanned.flatMap((s) => s.keys)) {
    const en = EN[k.text];
    if (en === undefined) problems.push(`${k.file}:${k.line} no English for ${JSON.stringify(k.text)}`);
    else if (placeholders(en).join() !== placeholders(k.text).join())
      problems.push(`${k.file}:${k.line} placeholders differ: ${JSON.stringify(k.text)} → ${JSON.stringify(en)}`);
  }
  assert.deepEqual(problems.slice(0, 40), [], `${problems.length} problems`);
});

test("i18n: dictionaries are English, agree with each other, and every UI entry is used", () => {
  const used = new Set(scanned.flatMap((s) => s.keys.map((k) => k.text)));
  const problems: string[] = [];
  const seen = new Map<string, string>();
  for (const [group, dict] of Object.entries(GROUPS)) {
    for (const [ko, en] of Object.entries(dict)) {
      if (HANGUL.test(en)) problems.push(`${group}: Korean in the English of ${JSON.stringify(ko)}`);
      if (!en.trim()) problems.push(`${group}: empty English for ${JSON.stringify(ko)}`);
      const other = seen.get(ko);
      if (other !== undefined && other !== en) problems.push(`${group}: ${JSON.stringify(ko)} translated two ways`);
      seen.set(ko, en);
      if (group !== "BOOK" && !used.has(ko)) problems.push(`${group}: unused entry ${JSON.stringify(ko)}`);
    }
  }
  assert.deepEqual(problems.slice(0, 40), [], `${problems.length} problems`);
});

test("i18n: t() fills placeholders, particles and plurals", () => {
  try {
    setLangForTest("ko");
    assert.equal(t("{pin|이/가} 바뀌지 않았습니다", { pin: "GP5" }), "GP5가 바뀌지 않았습니다");
    assert.equal(t("{name|을/를} 찾지 못했습니다", { name: "LED" }), "LED를 찾지 못했습니다");
    assert.equal(t("와이어 {n}개", { n: 3 }), "와이어 3개");
    setLangForTest("en");
    assert.equal(t("보내기"), "Send");
    // Not in a dictionary: the Korean, filled in.
    assert.equal(t("사전에 없는 말 {n}", { n: 1 }), "사전에 없는 말 1");
  } finally {
    setLangForTest("ko");
  }
});

test("i18n: the lang query decides even when saving it to storage fails", () => {
  const g = globalThis as Record<string, unknown>;
  const saved = { location: g.location, localStorage: g.localStorage };
  const blocked = {
    getItem: () => null,
    setItem: () => {
      throw new DOMException("quota", "QuotaExceededError");
    },
  };
  try {
    // An English browser, storage that throws on write (blocked or full).
    Object.defineProperty(globalThis, "localStorage", { value: blocked, configurable: true, writable: true });
    for (const want of ["ko", "en"] as const) {
      Object.defineProperty(globalThis, "location", { value: { search: `?lang=${want}` }, configurable: true, writable: true });
      assert.equal(detect(), want);
    }
    // Reading throws too: the browser's languages decide, no crash.
    Object.defineProperty(globalThis, "localStorage", {
      value: { getItem: () => { throw new Error("blocked"); }, setItem: blocked.setItem },
      configurable: true,
      writable: true,
    });
    Object.defineProperty(globalThis, "location", { value: { search: "" }, configurable: true, writable: true });
    assert.ok(["ko", "en"].includes(detect()));
  } finally {
    Object.defineProperty(globalThis, "location", { value: saved.location, configurable: true, writable: true });
    Object.defineProperty(globalThis, "localStorage", { value: saved.localStorage, configurable: true, writable: true });
  }
});

test("i18n: every chapter title has English", () => {
  const chapters = JSON.parse(readFileSync(join(web, "src/book/chapters.json"), "utf8")) as string[][];
  assert.deepEqual(chapters.map((c) => c[1]).filter((title) => HANGUL.test(title) && !GROUPS.BOOK[title]), []);
});
