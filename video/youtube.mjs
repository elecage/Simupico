#!/usr/bin/env node
// What to paste into YouTube: the playlist's text, and for every finished video
// its title, description (with chapters from the .srt) and tags.
//   OUT=<folder of the finished videos> node video/youtube.mjs [script …]
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { OUT } from "./tools.mjs";
import { sentences, shown } from "./words.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
export const LINKS = {
  page: "https://elecage.github.io/Simupico/",
  source: "https://github.com/elecage/Simupico",
  book: "https://wikidocs.net/book/21671",
};
const ABOUT = `■ 시뮬레이터 Simupico
라즈베리파이 피코 2 W가 없어도 웹 브라우저에서 회로를 만들고 MicroPython 프로그램을 실행합니다. 설치나 가입은 필요 없고 스마트폰에서도 동작합니다.
실행하기: ${LINKS.page}
소스 코드: ${LINKS.source}

■ 교재 「라즈베리파이 피코 2W 레이드」
영상의 실습은 위키독스에 공개한 이 교재의 차례를 따릅니다. 원리와 자세한 설명은 교재에서 확인하세요.
교재 보기: ${LINKS.book}`;
const TAGS = ["라즈베리파이 피코", "피코 2 W", "Raspberry Pi Pico 2 W", "MicroPython", "마이크로파이썬", "시뮬레이터", "Simupico", "Dr.MCU"];

export const playlist = `제목
라즈베리파이 피코 2 W 실습 | Simupico와 MicroPython

설명
라즈베리파이 피코 2 W 실습을 처음 화면부터 차례로 따라 합니다. 부품을 놓고 배선한 다음 코드를 작성하고, 실행과 디버깅까지 한 편에 담았습니다. 새로 나오는 모듈, 클래스, 함수는 그때그때 설명합니다.
첫 영상에서 시뮬레이터 사용법을 익힌 다음 4장부터 보세요.

${ABOUT}
`;

const seconds = (s) => s.replace(",", ".").split(":").reduce((t, x) => t * 60 + Number(x), 0);
const stamp = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, "0")}`;
/** The start of every part. YouTube wants the first at 0:00, at least three, and ten seconds for each. */
export function chapters(script, srt) {
  const cues = srt.trim().split(/\n\n+/).map((b) => b.split("\n")).map(([, when, ...text]) => ({ at: seconds(when.split(" --> ")[0]), text: text.join(" ") }));
  const out = [{ at: 0, name: "소개" }];
  let i = 0;
  for (const x of script.steps) {
    const said = sentences(shown(x.say ?? ""));
    const name = x.step ?? (x.full && x.step === null ? x.full.small : null);
    if (name && said.length) {
      if (cues[i]?.text !== said[0]) throw new Error(`the .srt is not of this script: ${said[0]}`);
      out.push({ at: cues[i].at, name });
    }
    i += said.length;
  }
  const kept = [];
  for (const c of out) {
    // A part too short for YouTube gives way to the next one (the first must stay).
    if (kept.length > 1 && c.at - kept.at(-1).at < 10) kept.pop();
    if (!kept.length || c.at - kept.at(-1).at >= 10) kept.push(c);
  }
  if (kept.length < 3) throw new Error("fewer than three parts");
  return kept;
}

export function texts(name, script, srt) {
  const t = script.title;
  const [chapter] = t.small.split(" · ");
  const title = name === "guide" ? "Simupico 사용법 | 브라우저에서 하는 라즈베리파이 피코 2 W 실습" : `${t.title} | 라즈베리파이 피코 2 W MicroPython ${t.small.replace(" · ", " ")}`;
  if ([...title].length > 100) throw new Error(`the title is too long for YouTube: ${title}`);
  const text = `제목
${title}

설명
${t.lines.join(" ")}
${name === "guide" ? "부품 배치, 배선, 코드 작성, 실행, 네트워크 실습과 채점까지 화면을 하나씩 살펴봅니다." : `교재 ${chapter}의 실습을 처음 화면부터 차례로 만듭니다. 부품 배치, 배선, 코드 작성, 실행, 디버깅 순서로 진행합니다.`}

■ 차례
${chapters(script, srt).map((c) => `${stamp(c.at)} ${c.name}`).join("\n")}
${script.code ? `\n■ 코드\n${script.code}\n` : ""}
${ABOUT}

내레이션은 합성 음성입니다.

#라즈베리파이피코 #MicroPython #Simupico

태그
${[...TAGS, ...(name === "guide" ? ["사용법"] : [t.title])].join(", ")}
`;
  // YouTube refuses these two characters in a description.
  return text.replace(/</g, "＜").replace(/>/g, "＞");
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const out = OUT;
  const names = process.argv.length > 2 ? process.argv.slice(2) : readdirSync(path.join(here, "scripts")).map((f) => f.replace(".mjs", ""));
  writeFileSync(path.join(out, "playlist.txt"), playlist);
  for (const n of names) {
    const srt = path.join(out, `${n}.srt`);
    if (!existsSync(srt)) { console.log(`${n}: not filmed yet`); continue; }
    writeFileSync(path.join(out, `${n}.txt`), texts(n, (await import(`./scripts/${n}.mjs`)).default, readFileSync(srt, "utf8")));
    console.log(`${n}.txt`);
  }
}
