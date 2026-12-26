// What stands in for a language model. It does not understand anything: it
// looks for a few words, in Korean or English, and picks a tool of the list it
// was given. Like a real one it knows only what each request holds.

const has = (re) => (s) => re.test(s);
const ON = /켜|켠|켤|turn on|switch on|\bon\b/i;
const OFF = /꺼|끄|끈|끌|turn off|switch off|\boff\b/i;
const OPEN = /열|올려|올리|\bopen|\braise/i;
const CLOSE = /닫|내려|내리|\bclose|\blower/i;
const LIGHT = has(/조명|불|스탠드|전등|\blight|\blamp/i);
const HEATER = has(/전열기|히터|난로|난방|\bheater/i);
const BLIND = has(/블라인드|커튼|\bblind|\bcurtain/i);
const STATUS = has(/온도|몇 ?도|상태|더워|추워|덥|춥|temperature|status|how (warm|cold|hot)/i);
const RULE = has(/규칙|\brule/i);
const ABOVE = /넘으면|넘을 ?때|높으면|높아지면|이상이면|더우면|올라가면|above|over|exceeds|higher than|warmer than/i;
const BELOW = /내려가면|떨어지면|낮으면|낮아지면|이하면|이하이면|미만이면|below|under|lower than|colder than/i;

export const isKorean = (s) => /[가-힣]/.test(s);

/** The word that comes last decides: "the light I turned on: turn it off". */
function last(s, first, second) {
    const at = (re) => Math.max(-1, ...[...s.matchAll(new RegExp(re.source, "gi"))].map((m) => m.index));
    const [a, b] = [at(first), at(second)];
    return a === b ? undefined : a > b;
}

const number = (s, re) => {
    const m = re.exec(s);
    return m ? Number(m[1]) : undefined;
};

function blind(s) {
    const n = number(s, /(\d+)\s*(?:%|퍼센트|프로|percent)/i);
    if (n !== undefined) return n;
    if (/반(만|쯤| 정도)?( |$)|절반|half/i.test(s)) return 50;
    const open = last(s, OPEN, CLOSE);
    return open === undefined ? undefined : open ? 100 : 0;
}

/** One request, as tool calls; null when it is about nothing known. */
function command(s) {
    if (BLIND(s)) {
        const percent = blind(s);
        return percent === undefined ? null : ["blind_set", { percent }];
    }
    if (HEATER(s)) {
        const on = last(s, ON, OFF);
        if (on === undefined) return STATUS(s) ? ["read_status", {}] : null;
        return on ? ["heater_on", { minutes: number(s, /(\d+)\s*(?:분|min)/i) ?? 10 }] : ["heater_off", {}];
    }
    if (LIGHT(s)) {
        const on = last(s, ON, OFF);
        if (on !== undefined) return ["desk_light", { on }];
    }
    return STATUS(s) ? ["read_status", {}] : null;
}

const RULE_ACTION = (call) => {
    const [name, args] = call ?? [];
    if (name === "desk_light") return args.on ? "light_on" : "light_off";
    if (name === "blind_set") return args.percent >= 75 ? "blind_open" : args.percent <= 25 ? "blind_close" : "blind_half";
    return name === "heater_off" ? "heater_off" : name === "heater_on" ? "heater_on" : undefined;
};

/** "When it is over 28 degrees, close the blind." */
function rule(s) {
    if (RULE(s)) {
        const id = number(s, /(\d+)/);
        if (/지워|삭제|없애|remove|delete/i.test(s) && id !== undefined) return ["rule_remove", { id }];
        if (/목록|보여|뭐|무엇|알려|있어|list|show|what/i.test(s)) return ["rule_list", {}];
    }
    const action = RULE_ACTION(command(s));
    const hour = /(오후|저녁|밤|아침|오전)?\s*(\d+)\s*시[가에]?\s*(?:되면|에는|이면|마다|에)/.exec(s);
    if (hour && action) {
        const h = Number(hour[2]) + (/오후|저녁|밤/.test(hour[1] ?? "") && Number(hour[2]) < 12 ? 12 : 0);
        return ["rule_add", { sensor: "hour", op: ">", value: h - 1, action }];
    }
    const value = number(s, /(-?\d+(?:\.\d+)?)\s*(?:도|°|degree|c\b|[가-힣 ]*(?:넘|보다))/i) ?? number(s, /(?:above|over|below|under|than)\s*(-?\d+(?:\.\d+)?)/i);
    const op = ABOVE.test(s) ? ">" : BELOW.test(s) ? "<" : undefined;
    return op && value !== undefined && action ? ["rule_add", { sensor: "temperature_c", op, value, action }] : null;
}

const COMMON = /^(켜|끄|끈|정한|쓴|쓸|사용|장치|읽|값|때|같은|다시|없|있|도구|한다|the|and|for|with|this|that|turn|set|read|use|when|user|device)/i;
const PARTICLE = /(으로|에서|까지|부터|을|를|이|가|은|는|의|에|로|와|과|도)$/;

/** A tool the reader made: chosen by its name, or by a word its description begins with. */
function other(s, tools, known) {
    for (const t of tools) {
        if (known.has(t.name)) continue;
        const words = (t.description ?? "").split(/[^\p{L}\p{N}]+/u).slice(0, 4).map((w) => (w.length > 2 ? w.replace(PARTICLE, "") : w));
        if (!s.includes(t.name) && !words.some((w) => w.length > 1 && !COMMON.test(w) && s.toLowerCase().includes(w.toLowerCase()))) continue;
        const { properties = {}, required = [] } = t.input_schema ?? {};
        const args = {};
        const numbers = [...s.matchAll(/-?\d+(?:\.\d+)?/g)].map((m) => Number(m[0]));
        for (const [name, p] of Object.entries(properties)) {
            const value = p.enum ? p.enum.find((x) => s.includes(String(x))) : p.type === "boolean" ? last(s, new RegExp(`${ON.source}|${OPEN.source}`), new RegExp(`${OFF.source}|${CLOSE.source}`)) : p.type === "string" ? s : numbers.shift();
            if (value !== undefined) args[name] = value;
        }
        const lost = required.filter((r) => !(r in args));
        return lost.length ? { ask: lost } : [t.name, args];
    }
    return null;
}

const KNOWN = new Set(["desk_light", "blind_set", "heater_on", "heater_off", "read_status", "rule_add", "rule_list", "rule_remove"]);

/** "that one": what was talked about before, if the request holds it. */
function thing(history, s) {
    const switched = last(s, ON, OFF) !== undefined;
    for (const m of [...history].reverse()) {
        if (m.role !== "user") continue;
        if (!switched && BLIND(m.text)) return "블라인드 ";
        if (HEATER(m.text)) return "전열기 ";
        if (LIGHT(m.text)) return "조명 ";
    }
    return "";
}

function plan(history, tools) {
    const all = history.at(-1).text;
    const names = new Set(tools.map((t) => t.name));
    const one = (s) => {
        const mine = other(s, tools, KNOWN);
        if (mine) return mine;
        const r = rule(s);
        if (r) return r;
        const c = command(s);
        if (c) return c;
        return /아까|그거|그것|저거|다시|방금|\bit\b|that/i.test(s) ? command(thing(history.slice(0, -1), s) + s) : null;
    };
    // A rule holds a condition and an action; only plain requests are taken apart.
    const parts = rule(all) ? [all] : all.split(/(?<=[켜끄열닫하리])고 |그리고|, | and /).filter((s) => s.trim());
    const found = parts.map(one).filter(Boolean);
    const ask = found.find((f) => f.ask)?.ask;
    if (ask) return { ask };
    const calls = found.filter(([name]) => names.has(name));
    return { calls, missing: calls.length ? undefined : found[0]?.[0] };
}

const onOff = (v, ko) => (v === "on" ? (ko ? "켜짐" : "on") : ko ? "꺼짐" : "off");

/** A tool's result in words. */
function tell({ name, args, content }, ko) {
    let r;
    try {
        r = JSON.parse(content);
    } catch {
        return ko ? `결과: ${content}` : `Result: ${content}`;
    }
    if (r.ok === false) return ko ? `실행하지 못했다: ${r.error}` : `That did not work: ${r.error}`;
    const v = r.result ?? r;
    if (v?.error) return ko ? `실행하지 못했다: ${v.error}` : `That did not work: ${v.error}`;
    switch (name) {
        case "desk_light":
            return ko ? `조명을 ${v.light === "on" ? "켰다" : "껐다"}.` : `The light is ${v.light}.`;
        case "blind_set":
            return ko ? `블라인드를 ${v.blind_percent}%로 맞췄다.` : `The blind is at ${v.blind_percent}%.`;
        case "heater_on":
            return ko ? `전열기를 ${v.minutes}분 동안 켰다.` : `The heater is on for ${v.minutes} minutes.`;
        case "heater_off":
            return ko ? "전열기를 껐다." : "The heater is off.";
        case "read_status":
            return ko
                ? `지금 온도는 ${v.temperature_c}도, 조명은 ${onOff(v.light, ko)}, 블라인드는 ${v.blind_percent == null ? "아직 움직이지 않았고" : `${v.blind_percent}%`}, 전열기는 ${onOff(v.heater, ko)}이다.`
                : `It is ${v.temperature_c} °C, the light is ${v.light}, the blind ${v.blind_percent == null ? "has not moved yet" : `at ${v.blind_percent}%`} and the heater ${v.heater}.`;
        case "rule_add":
            return ko ? `규칙을 만들었다: ${v.rule}` : `I made the rule ${v.rule}`;
        case "rule_list":
            return v.rules?.length ? `${ko ? "규칙" : "Rules"}: ${v.rules.join(", ")}` : ko ? "저장된 규칙이 없다." : "There are no rules.";
        case "rule_remove":
            return v.removed ? (ko ? `규칙 ${args.id}번을 지웠다.` : `Rule ${args.id} is gone.`) : ko ? `${args.id}번 규칙이 없다.` : `There is no rule ${args.id}.`;
        default:
            return `${name}: ${JSON.stringify(v)}`;
    }
}

/**
 * `history`: `{role: "user", text}`, `{role: "assistant", text, calls}` and
 * `{role: "tool", name, args, content}`; `tools` as the Claude API takes them.
 * Returns `{text}` or `{calls: [[name, args]]}`.
 */
export function think(history, tools) {
    const question = history.findLast((m) => m.role === "user")?.text ?? "";
    const ko = isKorean(question);
    if (history.at(-1).role === "tool") {
        const from = history.findLastIndex((m) => m.role !== "tool") + 1;
        return { text: history.slice(from).map((r) => tell(r, ko)).join(" ") };
    }
    const { ask, calls, missing } = plan(history, tools);
    if (ask) return { text: ko ? `값이 더 필요하다: ${ask.join(", ")}` : `I still need: ${ask.join(", ")}` };
    if (calls.length) return { calls };
    if (missing) return { text: ko ? `그 일을 하는 도구(${missing})가 없다.` : `There is no tool for that (${missing}).` };
    return { text: ko ? "무엇을 하라는 말인지 모르겠다. 조명, 블라인드, 전열기, 온도, 규칙에 관한 말만 알아듣는다." : "I do not know what to do. I only follow words about the light, the blind, the heater, the temperature and rules." };
}

/** Roughly what a tokenizer would count. */
export function tokens(value) {
    const s = typeof value === "string" ? value : JSON.stringify(value);
    const korean = s.match(/[가-힣]/g)?.length ?? 0;
    return Math.ceil(korean * 0.9 + (s.length - korean) / 3.5);
}
