import { expect, test } from "@playwright/test";
import { readFileSync } from "node:fs";
import { brightness, hold, openProgram, output, runButton, status, typeCode } from "./helpers";

test("blinks the LED of chapter 5 and stops", async ({ page }) => {
  await openProgram(page, "ch05_blink");
  await runButton(page).click();
  await expect(status(page)).toContainText("실행 중");
  await expect.poll(brightness(page, "led15"), { intervals: [50] }).toBeGreaterThan(0.5);
  await expect.poll(brightness(page, "led15"), { intervals: [50] }).toBeLessThan(0.1);
  await page.getByRole("button", { name: "정지", exact: true }).click();
  await expect(status(page)).toHaveText("꺼짐");
});

test("board time keeps to real time", async ({ page }) => {
  await openProgram(page, "ch05_blink");
  await runButton(page).click();
  const seconds = async () => Number(/([\d.]+) s/.exec((await status(page).textContent())!)?.[1] ?? 0);
  await expect.poll(seconds).toBeGreaterThan(0.5);
  const [t0, s0] = [Date.now(), await seconds()];
  await page.waitForTimeout(3000);
  const ratio = (await seconds() - s0) / ((Date.now() - t0) / 1000);
  expect(ratio).toBeGreaterThan(0.85);
  expect(ratio).toBeLessThan(1.1);
  await page.getByRole("button", { name: "일시정지" }).click();
  await expect(status(page)).toContainText("일시정지");
});

test("a pressed button lights the LED", async ({ page }) => {
  await openProgram(page, "ch06_button_led");
  await runButton(page).click();
  await expect(status(page)).toContainText("실행 중");
  await expect.poll(brightness(page, "led15")).toBe(0);
  await hold(page, page.locator('[data-id="sw17"] [data-action="press"]').first(), async () => {
    await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  });
  await expect.poll(brightness(page, "led15")).toBe(0);
});

test("an error marks its line; the REPL answers", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await typeCode(page, "x = 41\nprint('안녕', x)\n1 / 0\n");
  await runButton(page).click();
  await expect(output(page)).toContainText("안녕 41");
  await expect(output(page)).toContainText("ZeroDivisionError");
  await expect(page.locator(".cm-error-line")).toHaveText("1 / 0");
  await expect(page.getByRole("button", { name: "main.py의 3번째 줄에서 오류가 발생했습니다" })).toBeVisible();
  const input = page.getByLabel("보드로 보낼 글자");
  await input.fill("x + 1");
  await input.press("Enter");
  await expect(output(page)).toContainText(">>> x + 1\n42\n>>>");
  // Mending the line takes the mark away.
  await typeCode(page, "while True: pass\n");
  await expect(page.locator(".cm-error-line")).toHaveCount(0);
  await runButton(page).click();
  await expect(status(page)).toContainText("실행 중");
  await page.getByRole("button", { name: "Ctrl+C" }).click();
  await expect(output(page)).toContainText("KeyboardInterrupt");
});

test("files stay on the board between runs, and leave with the project", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await typeCode(page, "import os\nprint('note.txt' in os.listdir())\nopen('note.txt', 'w').close()\n");
  await runButton(page).click();
  await expect(output(page)).toContainText("False");
  await expect(status(page)).toContainText("프로그램 끝");
  await runButton(page).click();
  await expect(output(page)).toContainText("True");
  page.on("dialog", (d) => void d.accept());
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.getByRole("button", { name: "새 프로젝트" }).click();
  await typeCode(page, "import os\nprint('note.txt' in os.listdir())\n");
  await runButton(page).click();
  await expect(output(page)).toContainText("False");
});

test("a reset starts main.py again", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await typeCode(page, "import machine\nif machine.reset_cause() == machine.WDT_RESET: print('다시 켜짐')\nelse:\n    machine.WDT(timeout=500)\n    while True: pass\n");
  await runButton(page).click();
  await expect(output(page)).toContainText("다시 켜짐");
});

test("the backup registers outlive deep sleep", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await typeCode(page, "import machine\nmem = machine.mem_backup()\nmem[0] += 1\nprint('켜짐', mem[0])\nif mem[0] < 3: machine.deepsleep(300)\n");
  await runButton(page).click();
  await expect(output(page)).toContainText("켜짐 3");
});

test("finds and opens a program in the book, edits it and puts it back", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.getByLabel("장이나 프로그램 찾기").fill("신호등");
  await page.getByRole("button", { name: /ch08_traffic_light\.py/ }).click();
  await expect(page.locator('[data-id="led11"]')).toBeVisible();
  const first = page.locator(".cm-line").first();
  await expect(first).toContainText("ch08_traffic_light.py");
  await typeCode(page, "print(1)");
  await expect(first).toHaveText("print(1)");
  await page.getByRole("button", { name: "원래대로" }).click();
  await expect(first).toContainText("ch08_traffic_light.py");
  await page.locator(".code-tools").getByRole("button", { name: "되돌리기" }).click();
  await expect(first).toHaveText("print(1)");
});

test("the work is there after a reload, and in my projects", async ({ page }) => {
  await openProgram(page, "ch05_blink");
  await typeCode(page, "print('내 코드')");
  await page.waitForTimeout(800);
  await page.goto("./");
  await expect(page.locator(".cm-content")).toHaveText("print('내 코드')");
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.getByRole("button", { name: "새 프로젝트" }).click();
  await expect(page.locator(".cm-content")).toContainText("led.toggle()");
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.getByText("내가 고친 프로젝트 1개").click();
  await page.locator("dialog").getByRole("button", { name: /^ch05_blink\.py/ }).first().click();
  await expect(page.locator(".cm-content")).toHaveText("print('내 코드')");
});

test("a saved file opens again", async ({ page }) => {
  await openProgram(page, "ch06_button_led");
  const [file] = await Promise.all([page.waitForEvent("download"), page.getByRole("button", { name: "저장" }).click()]);
  const text = readFileSync(await file.path(), "utf8");
  expect(JSON.parse(text).format).toBe("simupico-project");
  await page.goto("./?p=ch05_blink");
  await expect(page.getByLabel("프로젝트 이름")).toHaveValue("ch05_blink.py");
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.locator('dialog input[type="file"]').setInputFiles({ name: "x.json", mimeType: "application/json", buffer: Buffer.from(text) });
  await expect(page.getByLabel("프로젝트 이름")).toHaveValue("ch06_button_led.py");
  await expect(page.locator('[data-id="sw17"]')).toBeVisible();
});

test("adds a part, changes it, deletes and undoes", async ({ page }) => {
  await page.goto("./");
  await page.getByLabel("부품 찾기").fill("저항");
  await page.getByRole("button", { name: "저항", exact: true }).click();
  const inspector = page.getByRole("complementary", { name: "속성" });
  await inspector.getByLabel("ohms").fill("4.7k");
  await expect(page.locator('[data-id="resistor1"]')).toContainText("4.7");
  await inspector.getByRole("button", { name: "삭제" }).click();
  await expect(page.locator('[data-id="resistor1"]')).toHaveCount(0);
  await page.getByTitle("회로 되돌리기 (Ctrl+Z)").click();
  await expect(page.locator('[data-id="resistor1"]')).toBeVisible();
});

test("the display shows the pot; warnings are in Korean", async ({ page }) => {
  await openProgram(page, "ch14_big_number");
  await runButton(page).click();
  await expect(page.locator('[data-id="oled"] image')).toHaveAttribute("href", /^data:/);
  await expect(page.locator(".warnings")).toHaveCount(0);
  // GP15 (pin 20) straight to GND (pin 18).
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await page.locator('dialog input[type="file"]').setInputFiles({
    name: "short.json", mimeType: "application/json",
    buffer: Buffer.from(JSON.stringify({
      format: "simupico-project", version: 1, name: "short", entry: "main.py",
      files: [{ path: "main.py", text: "from machine import Pin\nPin(15, Pin.OUT, value=1)\nwhile True: pass\n" }],
      parts: [{ id: "pico", kind: "pico-2-w", x: 0, y: 0 }],
      wires: [{ id: "w1", a: { part: "pico", pin: "GP15" }, b: { part: "pico", pin: "GND_18" }, color: "#212121" }],
    })),
  });
  await runButton(page).click();
  await expect(page.locator(".warnings")).toContainText("GP15: 출력 핀에");
});

test("English", async ({ page }) => {
  await page.goto("./?lang=en");
  await expect(runButton(page)).toHaveText("▶ Run");
  await page.getByRole("button", { name: "Open", exact: true }).click();
  await expect(page.locator("dialog summary").nth(4)).toContainText("5 Digital outputExercises 0/3");
});
