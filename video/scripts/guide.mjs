// How to use the simulator, from the empty page to the exercises.

export default {
  title: { small: "시작하기", title: "Simupico 사용법", lines: ["피코 2 W 없이 브라우저에서 회로를 만들고 MicroPython을 실행합니다."] },
  parts: ["화면", "부품", "배선", "코드", "교재", "네트워크", "실습"],
  steps: [
    { say: "Simupico는 라즈베리파이 Pico 2 W 시뮬레이터입니다. 설치할 필요 없이 브라우저에서 회로를 만들고 MicroPython 프로그램을 실행합니다." },

    { step: "화면", full: null, say: "왼쪽은 부품 목록, 가운데는 회로입니다. 오른쪽에는 코드가 있고 아래는 시리얼 콘솔입니다.",
      do: async (v) => { await v.ring(".library", 1700); await v.ring("main", 1300); await v.ring(".side-code", 1400); await v.ring(".side-console", 2000); }, after: 1900 },
    { say: "처음에는 보드에 있는 LED를 깜빡이는 프로그램이 들어 있습니다. 실행을 눌러 보겠습니다.", do: async (v) => { await v.fit(); await v.run(); await v.status("실행 중"); await v.look("a44", "j63"); await v.wait(1500); }, after: 2600 },
    { say: "일시정지를 누르면 그 순간에 멈춥니다. 계속을 누르면 이어서 실행됩니다. 정지는 보드의 전원을 끄는 버튼입니다.", do: async (v) => { await v.click(v.button("일시정지")); await v.wait(1700); await v.click(v.button("계속")); await v.wait(1500); await v.stop(); } },

    { step: "부품", say: "이제 부품을 놓습니다. 검색 칸에 이름을 쓰면 찾는 부품만 남습니다. 누르면 회로에 놓입니다.", do: async (v) => { await v.fit(); await v.click(".part-search"); await v.page.keyboard.type("LED 5", { delay: 160 }); await v.wait(700); await v.add("LED 5mm", "led"); } },
    { say: "부품은 끌어서 옮깁니다. 다리를 구멍에 맞추면 꽂힙니다.", do: (v) => v.plug("led", "A", "a31") },
    { say: "부품을 고르면 속성 창이 나옵니다. LED의 색이나 저항의 값을 여기서 바꿉니다.", do: async (v) => { await v.ring(".inspector", 1800); const c = v.page.locator(".inspector select"); await v.hover(c); await c.selectOption("green"); await v.wait(900); await v.ring(v.part("led"), 1500); } },
    { say: "잘못 놓았으면 되돌리기를 누릅니다. {Ctrl+Z|컨트롤 제트}도 됩니다. 고른 부품을 지울 때는 Delete 키를 누릅니다.".replace("Delete", "{Delete|딜리트}"), do: async (v) => { await v.nothing(); await v.click(v.page.locator(".canvas-tools").getByRole("button", { name: "되돌리기" })); await v.wait(1100); await v.click(v.page.locator(".canvas-tools").getByRole("button", { name: "다시 하기" })); } },
    { say: "저항도 하나 놓겠습니다. 검색 칸을 비우면 목록이 다시 모두 나옵니다.", do: async (v) => { await v.click(".part-search"); await v.page.keyboard.press("ControlOrMeta+a"); await v.page.keyboard.press("Delete"); await v.add("저항", "r"); await v.plug("r", "1", "b31"); await v.nothing(); } },

    { step: "배선", say: "회로가 작아 보이면 마우스 휠로 확대합니다. 맞춤을 누르면 다시 전체가 보입니다.", do: async (v) => { await v.look("tn29", "bp29", "j62"); } },
    { say: "전선은 구멍 두 개를 차례로 누르면 놓입니다. 색은 왼쪽 목록 맨 아래에서 고릅니다.", do: async (v) => { await v.color("#212121"); await v.wire("e30", "bn29"); await v.wire("j61", "bn59"); }, after: 500 },
    { say: "중간에 빈 곳을 누르면 그 자리에서 꺾입니다. 그만두려면 {Esc|이에스씨} 키를 누릅니다.", do: async (v) => { await v.color("#1e88e5"); await v.wire("a35", "a45", [[0, -5], [10, -5]]); } },
    { say: "그런데 한 칸 옆에 잘못 꽂았습니다. 전선을 누르면 끝에 네모가 생깁니다. 이 네모를 끌어서 맞는 구멍으로 옮깁니다.", do: async (v) => {
      const p = await v.pinAt("a35"), q = await v.pinAt("a45"), r = await v.pinAt("a44"); const step = (await v.pinAt("a36")).x - p.x;
      await v.clickAt((p.x + q.x) / 2, p.y - 5 * step); await v.wait(1600); await v.drag(q, r); }, after: 1500 },
    { say: "구멍에 마우스를 올리면 전기로 이어진 곳이 모두 표시됩니다. 배선이 맞는지 볼 때 가장 먼저 해 보세요.", do: async (v) => { await v.nothing(); await v.point("a44"); await v.wait(2500); await v.point("e30"); } },

    { step: "코드", say: "코드는 오른쪽에서 고칩니다. 핀을 방금 배선한 {15번|십오번}으로 바꾸고 실행합니다.", do: async (v) => { await v.fit(); await v.replace('"LED"', "15"); await v.run(); await v.lit("led"); } },
    { say: "프로그램이 틀리면 콘솔에 오류가 나오고 코드에는 그 줄이 표시됩니다.", do: async (v) => { await v.replace("toggle", "togle"); await v.run(); await v.printed("AttributeError"); await v.ring(".side-console", 2200); }, after: 300 },
    { say: "고치고 다시 실행합니다. 코드에도 되돌리기가 따로 있습니다.", do: async (v) => { await v.replace("togle", "toggle"); await v.run(); await v.lit("led"); } },
    { say: "콘솔에서 Ctrl+C를 누르면 프로그램이 멈추고 꺾쇠 세 개가 나옵니다. 여기에 파이썬을 한 줄씩 써서 바로 시험해 봅니다.", do: async (v) => { await v.click(v.button("Ctrl+C")); await v.status("프로그램 끝"); if (await v.page.getByText("오류가 났습니다").count()) throw new Error("Ctrl+C is not an error"); await v.console("led.on()"); await v.lit("led"); await v.console("1 + 2"); }, after: 500 },
    { say: "직접 만든 모듈이나 데이터 파일은 더하기를 눌러 추가합니다.", do: async (v) => { await v.ring(v.button("파일 추가"), 3000); } },
    { say: "작업은 이 브라우저에 저절로 저장됩니다. 다른 컴퓨터로 옮기려면 저장을 눌러 파일로 받은 다음 그 컴퓨터에서 열기로 엽니다.", do: async (v) => { await v.wait(2600); await v.ring(v.button("저장"), 3000); await v.ring(v.button("열기"), 1800); } },

    { step: "교재", say: "교재의 프로그램도 들어 있습니다. 열기를 누르고 장을 고르면 회로와 코드가 함께 열립니다. 6장의 버튼 예제를 열어 보겠습니다.", do: (v) => v.openBook("디지털 입력", /ch06_button_led/), after: 1800 },
    { say: "실행한 다음 회로의 버튼을 마우스로 누르고 있어 보세요. 누르는 동안 LED가 켜집니다. 가변저항이나 센서도 마우스로 움직입니다.", do: async (v) => { await v.run(); await v.status("실행 중"); await v.wait(1200); const b = v.page.locator('[data-id="sw17"] [data-action="press"]'); await v.hold(b, 1600); await v.wait(700); await v.hold(b, 1300); } },

    { step: "네트워크", say: "Wi-Fi와 블루투스도 됩니다. 25장의 웹 서버를 열면 콘솔 옆에 네트워크 창이 생깁니다. 이 창에 가상 공유기와 휴대폰이 있습니다.", do: async (v) => { await v.openBook("웹", /ch25_server_basic/); await v.ring(".side-net", 3500); }, after: 1200 },
    { say: "실행하면 피코가 공유기에 접속하고 주소를 받습니다. 휴대폰에서 이동을 누르면 피코가 보낸 웹 페이지가 나옵니다.", do: async (v) => { await v.run(); await v.printed("http://"); await v.wait(1200); await v.click(v.button("이동")); await v.page.frameLocator(".side-net iframe").locator('a[href="/on"]').waitFor(); } },
    { say: "이 페이지에서 켜기를 누르면 회로의 LED가 켜집니다.", do: async (v) => { await v.click(v.page.frameLocator(".side-net iframe").locator('a[href="/on"]')); await v.lit("led15"); await v.ring(v.part("led15"), 1800); } },

    { step: "실습", say: "장마다 직접 풀어 보는 실습도 있습니다. 4장의 첫 실습을 열겠습니다.", do: (v) => v.openBook("꼭 필요한 전기", /실습 1\s*LED 켜기/) },
    { say: "오른쪽 위에 할 일이 나옵니다. 막히면 힌트를 하나씩 볼 수 있습니다.", do: async (v) => { await v.ring(".lesson", 2600); await v.click(v.page.getByRole("button", { name: /힌트 보기/ })); } },
    { say: "코드를 쓰고 확인하기를 누르면 시뮬레이터가 버튼을 누르고 시간을 재며 채점합니다. 지금은 쓴 코드가 없으니 통과하지 못합니다. 대신 무엇이 모자란지 알려 줍니다.", do: async (v) => { await v.click(v.button("확인하기")); await v.page.getByTestId("results").waitFor(); await v.wait(800); await v.ring(v.page.getByTestId("results"), 3500); }, after: 1200 },
    { step: null, full: { small: "정리", title: "Simupico 사용법", lines: ["부품을 눌러 놓고 구멍에서 구멍으로 배선한다", "코드를 쓰고 실행한다. 오류는 콘솔과 표시된 줄에서 찾는다", "교재 프로그램과 실습은 열기에 있다"] },
      say: "어느 실습이든 부품을 놓고 배선한 다음 코드를 써서 실행합니다. 다음 영상부터 장별 실습을 하나씩 만들어 보겠습니다." },
  ],
};
