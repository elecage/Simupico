import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n";
const CODE = `${HEAD}was = 1\n\nwhile True:\n    now = button.value()\n    if was == 1 and now == 0:\n        led.toggle()\n        time.sleep_ms(20)\n    was = now`;

export default {
  title: { small: "6장 · 실습 2", title: "버튼 토글 스위치", lines: ["버튼의 하강 엣지를 검출해 누를 때마다 LED의 출력을 반전합니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 버튼을 토글 스위치로 사용합니다. 한 번 누르면 LED가 켜지고 다시 누르면 꺼집니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품은 지난 실습과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 가운데 홈에 걸쳐 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "배선도 같습니다." },
    { say: "검은색 점퍼선으로 LED와 버튼을 GND에 연결합니다.", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED 신호선은 GP15에", do: (v) => led.signal(v) },
    { say: "버튼 신호선은 GP17에 연결합니다.", do: (v) => button.signal(v) },

    { step: "코드", say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "출력 핀과 입력 핀을 설정합니다.", do: (v) => v.type(`${HEAD}\n`, 40) },
    { say: "먼저 버튼의 레벨만 검사하는 코드를 작성합니다." },
    { say: "입력이 LOW이면 LED의 출력을 반전합니다.", do: (v) => v.type("while True:\n    if button.value() == 0:\n        led.toggle()", 80) },

    { step: "실행", say: "실행하고", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "버튼을 누르고 있으면 LED가 중간 정도의 밝기로 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(2600); await v.release(); } },
    { say: "누르고 있는 동안 루프가 매우 빠르게 반복되면서 출력이 계속 반전되기 때문입니다. 버튼을 뗐을 때의 상태도 예측할 수 없습니다." },
    { say: "필요한 것은 버튼의 레벨이 아니라 레벨이 변하는 순간, 즉 엣지입니다." },

    { step: "코드", card: { code: "하강 엣지 = 이전 상태 1, 현재 상태 0", lines: ["1 → 1  떼어져 있음(HIGH)", "1 → 0  하강 엣지: 누른 순간", "0 → 0  눌려 있음(LOW)", "0 → 1  상승 엣지: 뗀 순간"] },
      say: "버튼의 이전 상태와 현재 상태를 비교하면 엣지를 검출할 수 있습니다. {1에서 0으로|일에서 영으로} 바뀌는 순간이 하강 엣지이고, 버튼을 누른 순간입니다. 반대로 {0에서 1로|영에서 일로} 바뀌는 순간은 상승 엣지입니다." },
    { card: null, say: "코드를 삭제하고 다시 작성합니다.", do: (v) => v.clearCode() },
    { say: "이전 상태를 저장할 변수 was를 {1로|일로} 초기화합니다.", do: (v) => v.type(`${HEAD}was = 1\n\n`, 35) },
    { say: "루프를 반복할 때마다 현재 상태를 읽어 now에 저장합니다.", do: (v) => v.type("while True:\n    now = button.value()\n", 80) },
    { say: "하강 엣지에서만 LED의 출력을 반전합니다.", do: (v) => v.type("    if was == 1 and now == 0:\n        led.toggle()\n", 80) },
    { say: "그리고 {20밀리초|이십 밀리초} 지연을 추가합니다.", do: (v) => v.type("        time.sleep_ms(20)\n", 80) },
    { say: "기계식 버튼은 접점이 닫힐 때 몇 밀리초 동안 신호가 여러 번 흔들립니다. 이 현상을 채터링 또는 바운싱이라고 합니다. 한 번 눌러도 엣지가 여러 번 검출되므로, 신호가 안정될 때까지 지연하는 디바운싱이 필요합니다. 시뮬레이터의 버튼에는 채터링이 없지만 실제 보드에서는 반드시 처리해야 합니다." },
    { say: "마지막으로 현재 상태를 was에 저장합니다.", do: (v) => v.type("    was = now", 90) },
    { say: "이 줄은 if 블록이 아니라 while 블록에 있어야 합니다.", do: (v) => v.ringText("was = now") },

    { step: "실행", say: "실행합니다.", do: async (v) => { await v.ring(null); if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "한 번 누르면 켜지고", do: async (v) => { await v.tap("sw"); await v.lit("led"); } },
    { say: "다시 누르면 꺼집니다.", do: async (v) => { await v.tap("sw"); await v.lit("led", false); } },
    { say: "길게 누르고 있어도 한 번만 반전됩니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(2600); await v.lit("led"); await v.release(); } },

    { step: "디버깅", say: "이번에는 이전 상태를 갱신하는 줄의 들여쓰기가 잘못된 경우입니다." },
    { say: "마지막 줄을 if 블록으로 옮기고", do: (v) => v.replace("    was = now", "        was = now") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "처음 누르면 LED가 켜집니다.", do: async (v) => { await v.tap("sw"); await v.lit("led"); } },
    { say: "그런데 다시 눌러도 꺼지지 않습니다.", do: async (v) => { await v.tap("sw"); await v.wait(500); await v.tap("sw"); await v.lit("led"); } },
    { say: "프로그램을 중지하고 변수의 값을 확인합니다.", do: async (v) => { await v.click(v.button("Ctrl+C")); await v.status("프로그램 끝"); } },
    { say: "REPL에 now와 was를 입력합니다.", do: async (v) => { await v.console("now, was"); await v.printed("(1, 0)"); } },
    { say: "현재 상태는 {1인데|일인데} 이전 상태 was는 {0으로|영으로} 유지되고 있습니다.", do: (v) => v.ring(".side-console", 2800) },
    { say: "버튼을 뗀 상태가 was에 갱신되지 않은 것입니다. was가 {1로|일로} 돌아오지 않으니 하강 엣지 조건이 다시는 성립하지 않습니다." },
    { say: "들여쓰기를 원래대로 수정하고", do: (v) => v.replace("        was = now", "    was = now") },
    { say: "실행하면 누를 때마다 출력이 반전됩니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); await v.tap("sw"); await v.lit("led"); await v.wait(500); await v.tap("sw"); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 2를 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 2\s*버튼 토글 스위치/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "짧게 눌러도, 길게 눌러도 한 번만 반전됩니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2400) },
    { step: null, full: { small: "정리", title: "버튼 토글 스위치", lines: ["이전 상태와 현재 상태를 비교해 하강 엣지를 검출한다", "엣지 검출 후 20 ms 지연으로 디바운싱한다", "Ctrl+C로 중지하고 REPL에서 상태 변수를 확인한다"] },
      say: "이전 상태와 현재 상태를 비교하면 하강 엣지를 검출할 수 있습니다. 실제 버튼에는 디바운싱 처리도 필요합니다. 다음 실습에서는 버튼을 누르고 있는 시간을 측정합니다." },
  ],
};
