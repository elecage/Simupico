import { expect, test, type Page } from "@playwright/test";
import { brightness, openProgram, output, runButton, status, typeCode } from "./helpers";

test.describe.configure({ mode: "parallel" });

const phone = (page: Page) => page.frameLocator('iframe[title="피코가 보낸 웹 페이지"]');
const tab = (page: Page, name: string) => page.getByRole("region", { name: "네트워크" }).getByRole("tab", { name });

test("the phone opens the board's page, which works like a real one", async ({ page }) => {
  await openProgram(page, "ch25_server_async");
  await runButton(page).click();
  const bar = page.getByLabel("휴대폰 브라우저 주소");
  await expect(bar).toHaveValue("http://192.168.0.23/", { timeout: 15_000 });
  await expect(output(page)).toContainText("http://");
  await page.getByRole("button", { name: "이동", exact: true }).click();
  await expect(page.getByTestId("http-status")).toContainText("200");
  // The page asks the board by itself, and its button lights the LED.
  await expect(phone(page).locator("body")).toContainText(/\d+\.\d/);
  await phone(page).getByRole("button").first().click();
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await bar.fill("192.168.0.23/api/status");
  await bar.press("Enter");
  await expect(page.getByTestId("http-body")).toContainText('"temp"');
});

test("links of a page lead back to the board", async ({ page }) => {
  await openProgram(page, "ch25_server_basic");
  await runButton(page).click();
  await expect(output(page)).toContainText("http://", { timeout: 15_000 });
  await page.getByRole("button", { name: "이동", exact: true }).click();
  await phone(page).locator('a[href="/on"]').click();
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await expect(page.getByLabel("휴대폰 브라우저 주소")).toHaveValue(/\/on$/);
});

test("a wrong password, then the right one", async ({ page }) => {
  await openProgram(page, "ch24_connect");
  await tab(page, "공유기").click();
  await page.getByLabel("비밀번호").fill("something-else");
  await page.getByLabel("비밀번호").press("Enter");
  await runButton(page).click();
  await expect(output(page)).toContainText(/비밀번호|실패|오류/, { timeout: 20_000 });
  await expect(page.getByTestId("net-status")).toContainText("접속해 있지 않습니다");
  await page.getByLabel("비밀번호").fill("my-password");
  await page.getByLabel("비밀번호").press("Enter");
  await runButton(page).click();
  await expect(page.getByTestId("net-status")).toContainText("192.168.0.23", { timeout: 15_000 });
});

test("Home Assistant shows the board and switches its LED", async ({ page }) => {
  await openProgram(page, "ch26_ha");
  await runButton(page).click();
  const led = page.getByTestId("ha-switch").getByRole("button");
  await expect(led).toHaveText("꺼짐", { timeout: 20_000 });
  await led.click();
  await expect(led).toHaveText("켜짐");
  await expect.poll(brightness(page, "led15")).toBeGreaterThan(0.5);
  await expect(page.getByTestId("mqtt-log")).toContainText("homeassistant/switch");
});

test("sets up the Wi-Fi over the board's own access point", async ({ page }) => {
  await openProgram(page, "ch28_provision");
  // As a new device: with no network of its own.
  await tab(page, "공유기").click();
  await page.getByLabel("Wi-Fi 이름(SSID)").fill("new-home");
  await page.getByLabel("Wi-Fi 이름(SSID)").press("Enter");
  await runButton(page).click();
  await expect(output(page)).toContainText("설정 모드(", { timeout: 40_000 });
  const password = /비밀번호 ([0-9a-f]{8})/.exec((await output(page).textContent())!)![1];
  await tab(page, "휴대폰").click();
  await page.getByLabel("AP 비밀번호").fill("12345678");
  await page.getByRole("button", { name: "피코의 AP에 접속" }).click();
  await expect(page.getByText("비밀번호가 맞지 않습니다.")).toBeVisible();
  await page.getByLabel("AP 비밀번호").fill(password);
  await page.getByRole("button", { name: "피코의 AP에 접속" }).click();
  // The phone finds the portal by itself.
  await phone(page).locator('select[name="ssid"]').selectOption("new-home");
  await phone(page).locator('input[name="password"]').fill("my-password");
  await phone(page).getByRole("button").click();
  // It restarts; run again it joins the new network from the saved file.
  await expect(status(page)).toContainText("프로그램 끝", { timeout: 20_000 });
  await tab(page, "공유기").click();
  const input = page.getByLabel("보드로 보낼 글자");
  await input.fill("import provision; provision.connect_or_setup()");
  await input.press("Enter");
  await expect(page.getByTestId("net-status")).toContainText("192.168.0.23", { timeout: 20_000 });
});

test("a release from the PC goes onto the board", async ({ page }) => {
  await openProgram(page, "ch28_ota_update");
  await tab(page, "PC").click();
  await page.getByRole("button", { name: "배포", exact: true }).click();
  await expect(page.getByText("지금 배포된 버전: 1.0.0")).toBeVisible();
  await runButton(page).click();
  await expect(output(page)).toContainText("버전 1.0.0 (trial)", { timeout: 30_000 });
  await expect(output(page)).toContainText("app 버전 1.0.0");
});

test("deep sleep can be cut short", async ({ page }) => {
  await openProgram(page, "ch42_basic");
  await runButton(page).click();
  await expect(status(page)).toHaveText("딥 슬립", { timeout: 20_000 });
  await expect(output(page)).toContainText("보냄: 25.0°C 50%");
  const sent = page.getByTestId("mqtt-log").getByRole("button", { name: /node_\w+\/temp/ });
  const before = await sent.count();
  await page.getByRole("button", { name: "지금 깨우기" }).click();
  await expect(status(page)).toContainText("실행 중");
  await expect.poll(() => sent.count(), { timeout: 20_000 }).toBeGreaterThan(before);
});

test("nothing leaves the page", async ({ page }) => {
  const outside: string[] = [];
  // (The browser also reports requests that it did not make because the page's policy forbids them.)
  const report = (url: string) => !/^(http:\/\/(localhost|127\.0\.0\.1)|data:|blob:)/.test(url) && outside.push(url);
  page.on("requestfinished", (r) => report(r.url()));
  page.on("requestfailed", (r) => r.failure()?.errorText !== "csp" && report(`${r.url()} ${r.failure()?.errorText}`));
  await page.goto("./");
  await expect(runButton(page)).toBeEnabled();
  await typeCode(page, `import wifi, socket
wifi.connect("my-ssid", "my-password")
s = socket.socket()
s.bind(("0.0.0.0", 80))
s.listen(1)
print("ready")
while True:
    c, a = s.accept()
    c.recv(1000)
    c.send(b"HTTP/1.0 200 OK\\r\\nContent-Type: text/html\\r\\n\\r\\n<h1>hi</h1><img src='http://example.com/a.png'><script src='http://example.com/a.js'></script><script>fetch('http://example.com/b')</script>")
    c.close()
`);
  await runButton(page).click();
  await expect(output(page)).toContainText("ready", { timeout: 15_000 });
  await tab(page, "휴대폰").click();
  await page.getByRole("button", { name: "이동", exact: true }).click();
  await expect(phone(page).locator("h1")).toHaveText("hi");
  await page.waitForTimeout(1000);
  expect(outside).toEqual([]);
});
