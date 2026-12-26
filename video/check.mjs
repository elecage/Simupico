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
    // (The author's wording: 코드를 작성하다, 수정하다; 선택하다; 연결하다; 호출하다; 오류가 발생하다; not 쓰다, 고치다, 고르다, 잇다, 부르다, 나다. No colloquial 돌려 보다, 저절로, 까닭, 재다, 되풀이하다: the list is docs/style.md.)
    for (const x of s.steps) if (/코드[를가]? ?(쓰|쓴|쓸|써|씁)|쓴 코드|고[치칩친쳐칠]|고[르른를릅](?!게)|골[라랐]|(^|\s)(잇[습고는지]|이으|이은 |이을 |이어져|이어집)|돌려 보|오류가 나|\)[을를] (부르|불러|부른|씁)|그만두|잘못했|저절로|까닭|(^|\s)(재[고는면서어]|잽|잰|잴)|되풀이|빠뜨|지우고|지웁|제멋대로|헷갈|망가|어중간|적었습|적습니다|적으면|(LED|저항|부품|스위치)[을를도] 놓|코드를 넣|멈추고|뒤집|바꿉니다|[을를] 되돌|전선|파란 줄|(긴|짧은) 다리|번 줄|빈칸|박자|에지|꺼내|꺼냅|돌려[주준줍]|엉뚱|튑니다|튀는|손을 떼/.test([x.say, ...(x.full?.lines ?? []), ...(x.card?.lines ?? [])].join("\n"))) wrong.push(`${f}: wording: ${x.say}`);
    // Two sentences with one action: the voice would run ahead of the screen.
    for (const x of s.steps) if (x.do && sentences(x.say ?? "").length > 1) wrong.push(`${f}: more than one sentence for what is done: ${x.say}`);
    for (const x of s.steps) for (const t of x.say ? sentences(x.say) : []) if (unread(t).length) wrong.push(`${f}: how is ${unread(t)} read? ${t}`);
  }
  return wrong;
}

if (import.meta.filename === process.argv[1]) {
  const wrong = await problems();
  console.log(wrong.join("\n") || "every name is explained where it first appears");
  process.exitCode = wrong.length ? 1 : 0;
}
