import { expect, type Locator, type Page } from "@playwright/test";

/** Opens a textbook program and waits until it is there and can run. */
export async function openProgram(page: Page, name: string) {
  await page.goto(`./?p=${name}`);
  await expect(page.getByLabel("프로젝트 이름")).toHaveValue(`${name}.py`);
  await expect(runButton(page)).toBeEnabled();
}
export const runButton = (page: Page) => page.locator(".run");
export const status = (page: Page) => page.getByTestId("status");
export const output = (page: Page) => page.getByTestId("console-text");

/** Replaces the text of the file shown. */
export async function typeCode(page: Page, code: string) {
  const editor = page.locator(".cm-content");
  await editor.click();
  await page.keyboard.press("ControlOrMeta+a");
  await editor.fill(code);
}

export const brightness = (page: Page, part: string) => async () =>
  Number(await page.locator(`[data-id="${part}"] [data-brightness]`).first().getAttribute("data-brightness"));

/** Presses with the mouse and holds while `during` runs. */
export async function hold(page: Page, target: Locator, during: () => Promise<void>) {
  const box = (await target.boundingBox())!;
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await during();
  await page.mouse.up();
}
