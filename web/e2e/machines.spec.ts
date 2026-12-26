import { expect, test } from "@playwright/test";
import { openProgram, output, runButton } from "./helpers";

test.describe.configure({ mode: "parallel" });

test("a ball through the light gates is timed", async ({ page }) => {
  await openProgram(page, "ch47_gates");
  await runButton(page).click();
  await expect(output(page)).toContainText("공을 게이트 사이로 던지세요");
  await page.locator('[data-action="key:ball"]').click();
  await expect(output(page)).toContainText(/속도 (49|50)\.\d+m\/s/);
});

test("the conveyor carries a part to its end", async ({ page }) => {
  await openProgram(page, "ch48_belt");
  await runButton(page).click();
  const line = page.locator("[data-passed]");
  await expect(output(page)).toContainText(/속도 +8\d\.\dmm\/s/);
  await page.locator('[data-action="key:good"]').click();
  await expect(line).toHaveAttribute("data-items", "1");
  await expect(line).toHaveAttribute("data-passed", "1", { timeout: 20_000 });
});

test("a PIO logic analyser loses samples when the processor moves them", async ({ page }) => {
  await openProgram(page, "ch45_logic");
  await runButton(page).click();
  await expect(output(page)).toContainText("FIFO 멈춤 1");
});
