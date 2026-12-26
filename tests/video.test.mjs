// The videos' scripts explain what they use (the recording itself is not run here).
import assert from "node:assert/strict";
import { test } from "node:test";
import { namesIn, problems } from "../video/check.mjs";
import { read, shown } from "../video/words.mjs";
import { texts } from "../video/youtube.mjs";

test("every module, class and function is explained where it first appears", async () => {
  assert.deepEqual(await problems(), []);
});

test("the names a program uses", () => {
  const code = `from machine import Pin, PWM as P\nimport time\nled = Pin(15, Pin.OUT)  # led.nothing()\ndef blink(n):\n    led.on()\n    time.sleep(n)\nblink(1)\nprint("a.b()")\n`;
  assert.deepEqual(namesIn(code).sort(), ["OUT", "PWM", "Pin", "machine", "on", "sleep", "time"]);
});

test("what is shown and what is read", () => {
  assert.equal(shown("{15번|십오번} 핀"), "15번 핀");
  assert.equal(read("GP15에 330Ω, {15번|십오번} 핀"), "지피 십오에 삼백삼십 옴, 십오번 핀");
  assert.equal(shown("채점합니다"), "채점합니다");
  assert.equal(read("채점합니다"), "채쩜합니다");
});

test("the text for YouTube has the parts with their times, and nothing it refuses", () => {
  const parts = ["부품", "코드", "실행"];
  const script = { title: { small: "4장 · 실습 1", title: "LED 켜기", lines: ["LED를 켭니다."] }, code: "if a > 1:\n    pass", steps: [{ say: "먼저." }, ...parts.map((step) => ({ step, say: `${step}입니다. 끝.` }))] };
  const at = (n) => `00:${String(Math.floor(n / 60)).padStart(2, "0")}:${String(n % 60).padStart(2, "0")},000`;
  const srt = ["먼저.", ...parts.flatMap((p) => [`${p}입니다.`, "끝."])].map((x, i) => `${i + 1}\n${at(i * 15)} --> ${at(i * 15 + 2)}\n${x}\n`).join("\n");
  const t = texts("ch04-1", script, srt);
  assert.match(t, /0:00 소개\n0:15 부품\n0:45 코드\n1:15 실행\n/);
  assert.doesNotMatch(t, /[<>]/);
  assert.throws(() => texts("ch04-1", { ...script, steps: script.steps.slice(1) }, srt), /not of this script/);
});
