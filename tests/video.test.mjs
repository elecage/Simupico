// The videos' scripts explain what they use (the recording itself is not run here).
import assert from "node:assert/strict";
import { test } from "node:test";
import { namesIn, problems } from "../video/check.mjs";
import { read, shown } from "../video/words.mjs";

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
