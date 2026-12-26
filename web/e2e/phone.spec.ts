import { devices, expect, test } from "@playwright/test";
import { brightness, openProgram, output, runButton, status, typeCode } from "./helpers";

test.use({ ...devices["Pixel 7"], locale: "ko-KR" });

test("runs, shows one thing at a time, nothing sticks out", async ({ page }) => {
  await openProgram(page, "ch05_blink");
  await runButton(page).tap();
  await expect.poll(brightness(page, "led15"), { intervals: [50] }).toBeGreaterThan(0.5);
  await expect(page.locator(".code")).toBeHidden();
  await page.getByRole("button", { name: "코드", exact: true }).tap();
  await expect(page.locator(".cm-content")).toBeVisible();
  await expect(page.locator(".canvas")).toHaveCount(0);
  await expect(status(page)).toContainText("실행 중");
  await page.getByRole("button", { name: "시리얼", exact: true }).tap();
  await expect(output(page)).toBeVisible();
  for (const view of ["회로", "코드", "시리얼"]) {
    await page.locator(".tabs").getByRole("button", { name: view }).tap();
    expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  }
});

test("a failed line is one tap away", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await page.getByRole("button", { name: "코드", exact: true }).tap();
  await typeCode(page, "print('시작')\nnope()\n");
  await runButton(page).tap();
  await page.getByRole("button", { name: "시리얼", exact: true }).tap();
  await page.getByRole("button", { name: "main.py의 2번째 줄에서 오류가 발생했습니다" }).tap();
  await expect(page.locator(".cm-error-line")).toHaveText("nope()");
  await expect(page.locator(".cm-error-line")).toBeVisible();
});

test("wires two pins by tapping, and takes the wire out", async ({ page }) => {
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await page.getByRole("button", { name: "회로 수정" }).tap();
  await page.getByRole("button", { name: "배선", exact: true }).tap();
  const tapPin = async (part: string, pin: string) => {
    const box = (await page.locator(`[data-pins="${part}"] [data-pin="${pin}"]`).boundingBox())!;
    await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height / 2);
  };
  const wires = page.locator("[data-wire]");
  const before = await wires.count();
  await tapPin("bb1", "a5");
  await expect(page.getByTestId("sheet")).toContainText("bb1.a5에서 점퍼선을 뺍니다");
  await expect(page.locator(".wiring-hint")).toBeHidden();
  await page.waitForTimeout(400);
  await tapPin("bb1", "a9");
  await expect(wires).toHaveCount(before + 1);
  await page.getByRole("button", { name: "되돌리기" }).tap();
  await expect(wires).toHaveCount(before);
  await page.getByRole("button", { name: "부품 추가" }).tap();
  await page.getByRole("dialog", { name: "부품 추가" }).getByRole("button", { name: "LED 5mm" }).tap();
  await expect(page.getByTestId("sheet")).toContainText("led1");
  await page.getByTestId("sheet").getByRole("button", { name: "삭제" }).tap();
  await expect(page.locator('[data-id="led1"]')).toHaveCount(0);
});

test("a tap on a part in the breadboard selects it and draws no wire", async ({ page }) => {
  await openProgram(page, "ch05_blink");
  await page.getByRole("button", { name: "회로 수정" }).tap();
  const wires = await page.locator("[data-wire]").count();
  // (The first tap zooms in.) Neither the sheet nor the tools may cover a part that is in view.
  const canvas = (await page.locator("svg.canvas").boundingBox())!;
  for (const id of ["led15", "r15", "led15"]) {
    const box = (await page.locator(`[data-id="${id}"]`).boundingBox())!;
    const [x, y] = [box.x + box.width / 2, box.y + box.height / 2];
    expect(y).toBeGreaterThan(canvas.y);
    expect(y).toBeLessThan(canvas.y + canvas.height);
    await page.touchscreen.tap(x, y);
    await expect(page.getByTestId("sheet")).toContainText(id);
    await page.waitForTimeout(400);
  }
  await expect(page.locator("[data-wire]")).toHaveCount(wires);
  await expect(page.getByTestId("sheet")).not.toContainText("점퍼선을 뺍니다");
});

test("an exercise has its own tab", async ({ page }) => {
  await page.goto("./?l=ch06-2");
  await expect(page.locator(".lesson")).toContainText("버튼 토글 스위치");
  await page.getByRole("button", { name: "확인하기" }).tap();
  await expect(page.getByTestId("results").locator(".no").first()).toBeVisible({ timeout: 20_000 });
  expect(await page.evaluate(() => document.documentElement.scrollWidth - innerWidth)).toBe(0);
  await page.locator(".tabs").getByRole("button", { name: "코드" }).tap();
  await expect(page.locator(".lesson")).toBeHidden();
  await page.locator(".tabs").getByRole("button", { name: "실습" }).tap();
  // The result is still there.
  await expect(page.getByTestId("results")).toBeVisible();
});
