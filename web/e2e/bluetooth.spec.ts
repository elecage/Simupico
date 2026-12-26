import { expect, test, type Page } from "@playwright/test";
import { brightness, openProgram, output, runButton } from "./helpers";

test.describe.configure({ mode: "parallel" });

const button = (page: Page, name: string) => page.getByRole("button", { name, exact: true });
const found = (page: Page, name: string) => page.getByTestId("ble-found").getByRole("listitem").filter({ hasText: name });

async function connect(page: Page, name: string) {
  await runButton(page).click();
  await button(page, "스캔").click();
  await expect(found(page, "Soundbar")).toBeVisible({ timeout: 10_000 });
  await found(page, name).getByRole("button", { name: "연결", exact: true }).click({ timeout: 15_000 });
}

test("the phone reads the thermometer and is told of changes", async ({ page }) => {
  await openProgram(page, "ch27_temp_sensor");
  await connect(page, "pico-temp");
  const temperature = page.getByTestId("char-2a6e");
  await temperature.getByRole("button", { name: "읽기" }).click();
  await expect(temperature.locator("output")).toContainText(/\d\d\.\d\d °C/);
  await temperature.getByRole("button", { name: "알림 켜기" }).click();
  await expect(temperature.getByRole("button", { name: "알림 끄기" })).toBeVisible();
  await expect(output(page)).toContainText("연결됨: Device(ADDR_RANDOM");
  await button(page, "연결 끊기").click();
  await expect(output(page)).toContainText("연결 끊김");
  await expect(button(page, "스캔")).toBeVisible();
});

test("commands over the UART service light the LED", async ({ page }) => {
  await openProgram(page, "ch27_uart");
  await connect(page, "pico-uart");
  await button(page, "알림 켜기").first().click();
  const box = page.getByLabel("피코에 보낼 글자");
  await box.fill("led on");
  await box.press("Enter");
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await expect(page.getByTestId("uart-log")).toContainText("LED 켜짐");
  await box.fill("temp");
  await box.press("Enter");
  await expect(page.getByTestId("uart-log")).toContainText(/온도 \d/);
});

test("Home Assistant discovers the BTHome sensor", async ({ page }) => {
  await openProgram(page, "ch27_bthome");
  await runButton(page).click();
  const card = page.getByTestId("bthome");
  await expect(card).toContainText("pico-bthome", { timeout: 15_000 });
  await card.getByRole("button", { name: "추가" }).click();
  await expect(card).toContainText(/온도\s*\d\d\.\d\d °C/);
  // Nobody can connect to it.
  await button(page, "스캔").click();
  await expect(found(page, "pico-bthome")).toContainText("연결을 받지 않음", { timeout: 15_000 });
  await found(page, "pico-bthome").getByText("광고 내용").click();
  await expect(found(page, "pico-bthome")).toContainText("UUID 0xFCD2");
});
