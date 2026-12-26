import { expect, test, type Page } from "@playwright/test";
import { brightness, openProgram, output, runButton } from "./helpers";

test.describe.configure({ mode: "parallel" });

const chat = (page: Page) => page.getByTestId("chat");

test("a message on Telegram becomes a request to the model and lights the LED", async ({ page }) => {
  await page.goto("./?p=agent_app");
  await expect(page.getByLabel("프로젝트 이름")).toHaveValue(/agent_app/);
  await runButton(page).click();
  await expect(chat(page)).toContainText("켜졌다", { timeout: 30_000 });
  await page.getByRole("button", { name: "조명 켜 줘" }).click();
  await expect(chat(page)).toContainText("조명을 켰다.", { timeout: 20_000 });
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await page.getByRole("tab", { name: "AI", exact: true }).click();
  await expect(page.getByTestId("model-log")).toContainText('desk_light({"on":true})');
});

test("the agent on the PC uses the board's tools, with the right token only", async ({ page }) => {
  await openProgram(page, "ch36_tool_server");
  await runButton(page).click();
  await expect(output(page)).toContainText("도구 서버: http://192.168.0.23", { timeout: 20_000 });
  await page.getByRole("button", { name: "조명 켜 줘" }).click();
  await expect(chat(page)).toContainText("조명을 켰다.", { timeout: 20_000 });
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await page.getByLabel("TOOL_TOKEN").fill("wrong");
  await page.getByLabel("메시지").fill("조명 꺼 줘");
  await page.getByLabel("메시지").press("Enter");
  await expect(chat(page)).toContainText("토큰을 받아들이지 않았습니다", { timeout: 20_000 });
});
