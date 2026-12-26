import { expect, test, type Page } from "@playwright/test";
import { runButton, typeCode } from "./helpers";

test.describe.configure({ mode: "parallel" });

const RIGHT = `from machine import Pin
import time
led = Pin(15, Pin.OUT)
button = Pin(17, Pin.IN, Pin.PULL_UP)
while True:
    led.value(not button.value())
    time.sleep_ms(10)
`;
const check = (page: Page) => page.getByRole("button", { name: "확인하기" });
const results = (page: Page) => page.getByTestId("results");

test("an exercise: hints, a failed check, the answer, and what is remembered", async ({ page }) => {
  await page.goto("./");
  await page.getByRole("button", { name: "열기", exact: true }).click();
  const dialog = page.getByRole("dialog", { name: "프로젝트 열기" });
  await dialog.locator("summary", { hasText: "디지털 입력" }).click();
  await dialog.getByRole("button", { name: /버튼을 누르는 동안/ }).click();
  await page.getByRole("button", { name: /힌트 보기/ }).click();
  await expect(page.locator(".lesson")).toContainText("누르면 0입니다");
  await check(page).click();
  await expect(results(page).locator(".no")).toHaveCount(1, { timeout: 20_000 });
  await expect(results(page)).toContainText("꺼져 있던 때가 있습니다");
  await expect(page.getByTestId("story")).toContainText("1초: 버튼을 0.8초 누름");
  await typeCode(page, RIGHT);
  // What was found belonged to the old program.
  await expect(results(page)).toHaveCount(0);
  await check(page).click();
  await expect(page.locator(".passed")).toContainText("다 됐습니다", { timeout: 20_000 });
  await expect(runButton(page)).toBeEnabled();
  await page.waitForTimeout(800);
  await page.getByRole("button", { name: /다음: 버튼 토글/ }).click();
  await expect(page.locator(".lesson")).toContainText("길게 누르고 있어도");
  await expect(page.locator(".lesson .done")).toHaveCount(0);
  // The dialog shows it as solved, and opens the answer again.
  await page.getByRole("button", { name: "열기", exact: true }).click();
  await expect(dialog.locator("summary", { hasText: "디지털 입력" })).toContainText("실습 1/3");
  await dialog.locator("summary", { hasText: "디지털 입력" }).click();
  await dialog.getByRole("button", { name: /버튼을 누르는 동안/ }).click();
  await expect(page.locator(".cm-content")).toContainText("not button.value()");
});

test("an exercise about the circuit is solved by changing a part", async ({ page }) => {
  await page.goto("./?l=ch04-2");
  await check(page).click();
  await expect(results(page)).toContainText("밝기는 100%", { timeout: 20_000 });
  await page.locator('[data-id="r15"]').first().click();
  await page.getByLabel("ohms").fill("2.2k");
  await page.getByLabel("ohms").press("Enter");
  await check(page).click();
  await expect(page.locator(".passed")).toBeVisible({ timeout: 20_000 });
});

test("an exercise with the phone's browser: secrets are there, and the story tells what the phone asked", async ({ page }) => {
  await page.goto("./?l=ch25-2");
  await expect(page.getByRole("tab", { name: "secrets.py" })).toBeVisible();
  await check(page).click();
  await expect(results(page)).toContainText("상태 코드 400이 와야 하는데 200이 왔습니다", { timeout: 20_000 });
  await expect(page.getByTestId("story")).toContainText("6초: 휴대폰이 GET /level?v=150");
});

test("an exercise solved with a module of its own", async ({ page }) => {
  await page.goto("./?l=ch37-1");
  await typeCode(page, `from rule import Rule\nrule = Rule()\nwhile True:\n    print("경보" if rule.update(float(input())) else "정상")\n`);
  await check(page).click();
  await expect(results(page)).toContainText("ImportError", { timeout: 20_000 });
  await page.getByRole("button", { name: "파일 추가" }).click();
  await page.keyboard.type("rule.py");
  await page.keyboard.press("Enter");
  await expect(page.getByRole("tab", { name: "rule.py" })).toBeVisible();
  await typeCode(page, `class Rule:\n    alarm = False\n    def update(self, t):\n        self.alarm = t >= 30 or (self.alarm and t > 28)\n        return self.alarm\n`);
  await check(page).click();
  await expect(page.locator(".passed")).toBeVisible({ timeout: 20_000 });
});
