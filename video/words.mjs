import { createHash } from "node:crypto";
import path from "node:path";

// What the captions show and what the voice reads. A script writes
// {shown|read} where a word is read in a way of its own; the common ones are here.
const DIGITS = ["영", "일", "이", "삼", "사", "오", "육", "칠", "팔", "구"];
const number = (n) =>
  n === 0 ? "영" : [[1000, "천"], [100, "백"], [10, "십"], [1, ""]].map(([u, name]) => {
    const d = Math.floor(n / u) % 10;
    return d ? (d > 1 || u === 1 ? DIGITS[d] : "") + name : "";
  }).join("");
/** 330 Ω: a number below 10,000 and its unit. */
const unit = (name) => (_, n) => `${number(Number(n))} ${name}`;
const WORDS = [
  [/\bGP(\d+)/g, (_, n) => `지피 ${number(Number(n))}`],
  [/Pin\.OUT/g, "핀 아웃"], [/Pin\.IN/g, "핀 인"], [/\bPin\b/g, "핀"],
  [/\bon\(\)/g, "온"], [/\boff\(\)/g, "오프"], [/\bprint\(?\)?/g, "프린트"],
  [/\bfrom\b/g, "프롬"], [/\bimport\b/g, "임포트"], [/\bmachine\b/g, "머신"],
  [/\bLED\b/g, "엘이디"], [/\bGND\b/g, "그라운드"], [/\bUSB\b/g, "유에스비"], [/Wi-Fi/g, "와이파이"], [/\bMQTT\b/g, "엠큐티티"],
  [/Pico 2 W|피코 2 W/g, "피코 투 더블유"], [/Simupico/g, "시뮤피코"], [/MicroPython/g, "마이크로파이썬"],
  [/\btime\.sleep\(\)|\bsleep\(\)|\bsleep\b/g, "슬립"], [/\btoggle\(\)/g, "토글"], [/\bticks_ms\(\)/g, "틱스 엠에스"], [/\bticks_diff\(\)/g, "틱스 디프"], [/\bticks_add\(\)/g, "틱스 애드"],
  [/\bsleep_ms\(\)/g, "슬립 엠에스"], [/\bvalue\(\)/g, "밸류"], [/Pin\.PULL_UP|\bPULL_UP\b/g, "풀업"], [/\bnot\b/g, "낫"], [/\bwas\b/g, "워즈"], [/\bnow\b/g, "나우"], [/\bstart\b/g, "스타트"], [/\bwas_on\b/g, "워즈 온"], [/\bif\b/g, "이프"], [/\belse\b/g, "엘스"],
  [/\birq\(\)/g, "아이알큐"], [/Pin\.IRQ_FALLING|\bIRQ_FALLING\b/g, "아이알큐 폴링"], [/\bhandler\b/g, "핸들러"], [/\btrigger\b/g, "트리거"], [/\bglobal\b/g, "글로벌"], [/\bcount\b/g, "카운트"], [/\bpressed_at\b/g, "프레스드 앳"], [/\bpressed(?:\(\))?/g, "프레스드"], [/\bNone\b/g, "논"], [/\brandint\(\)/g, "랜드인트"], [/\brandom\b/g, "랜덤"],
  [/\btime\b/g, "타임"], [/\bwhile\b/g, "와일"], [/\bTrue\b/g, "트루"], [/\bfor\b/g, "포"], [/NameError/g, "네임 에러"], [/Traceback/g, "트레이스백"], [/IndexError/g, "인덱스 에러"],
  [/SyntaxError/g, "신택스 에러"], [/main\.py/g, "메인 파이"], [/\bREPL\b/g, "레플"], [/\bHIGH\b/g, "하이"], [/\bLOW\b/g, "로우"], [/\bGPIO\b/g, "지피아이오"], [/\bFalse\b/g, "폴스"],
  [/\b(\d{1,4})\s?Ω/g, unit("옴")], [/\b(\d{1,4})\s?V\b/g, unit("볼트")], [/\b(\d{1,4})\s?mA\b/g, unit("밀리암페어")], [/Ctrl\+C/g, "컨트롤 씨"], [/Ctrl\+Z/g, "컨트롤 제트"],
  // Tensed though the spelling does not show it: the voice would read them as written.
  [/채점/g, "채쩜"], [/문법/g, "문뻡"], [/글자/g, "글짜"], [/조건/g, "조껀"], [/측정/g, "측쩡"],
];

/** Which of the ten voices, and how fast: 1 is about six syllables a second, too fast for explaining. */
export const VOICE = { sid: 0, speed: 0.95 };

export const shown = (text) => text.replace(/\{([^|{}]*)\|[^{}]*\}/g, "$1");
export function read(text) {
  let s = text.replace(/\{[^|{}]*\|([^{}]*)\}/g, "$1");
  for (const [a, b] of WORDS) s = s.replace(a, b);
  return s;
}
/** Latin letters left over: the voice would read them as English. */
export const unread = (text) => read(text).match(/[A-Za-z_]{2,}/g) ?? [];
export const sentences = (text) => text.split(/(?<=[.?!])\s+/).filter(Boolean);
/** What voice.py is asked for; the file's name changes with the text and the voice. */
export const job = (out, s) => {
  const text = read(s);
  const id = createHash("sha1").update(JSON.stringify([text, VOICE])).digest("hex").slice(0, 16);
  return { ...VOICE, text, file: path.join(out, "voice", `${id}.wav`) };
};
