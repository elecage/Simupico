import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n";
const CODE = `${HEAD}was = 1\n\nwhile True:\n    now = button.value()\n    if was == 1 and now == 0:\n        led.toggle()\n        time.sleep_ms(20)\n    was = now`;

export default {
  title: { small: "6장 · 실습 2", title: "스탠드 스위치", lines: ["버튼을 한 번 누르면 켜지고, 다시 누르면 꺼지게 합니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 책상 스탠드처럼 동작하는 버튼을 만듭니다. 한 번 누르면 켜지고 다시 누르면 꺼집니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품은 지난 실습과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 가운데 홈에 걸쳐 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "배선도 같습니다." },
    { say: "검은 전선으로 LED와 버튼을 GND에 연결합니다.", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED는 GP15에", do: (v) => led.signal(v) },
    { say: "버튼은 GP17에 연결합니다.", do: (v) => button.signal(v) },

    { step: "코드", say: "예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "핀 두 개를 준비합니다.", do: (v) => v.type(`${HEAD}\n`, 40) },
    { say: "먼저 떠오르는 방법은 이렇습니다." },
    { say: "버튼이 눌려 있으면 LED의 상태를 반전합니다.", do: (v) => v.type("while True:\n    if button.value() == 0:\n        led.toggle()", 80) },

    { step: "실행", say: "실행하고", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "버튼을 누르고 있으니 LED가 중간 정도의 밝기로 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(2600); await v.release(); } },
    { say: "누르고 있는 동안 반복문이 아주 빠르게 실행되면서 LED를 계속 켜고 끄기 때문입니다. 손을 뗐을 때 켜져 있을지 꺼져 있을지도 알 수 없습니다." },
    { say: "필요한 것은 눌려 있는지가 아니라 방금 눌렸는지입니다." },

    { step: "코드", card: { code: "방금 눌렸다 = 이전 값 1, 현재 값 0", lines: ["1 → 1  누르지 않고 있다", "1 → 0  방금 눌렸다", "0 → 0  누르고 있다", "0 → 1  방금 손을 뗐다"] },
      say: "버튼의 값을 이전 값과 비교하면 알 수 있습니다. {1이었다가 0이 되면|일이었다가 영이 되면} 방금 눌린 것입니다. 계속 누르고 있으면 {0 다음에 또 0이라서|영 다음에 또 영이라서} 구분됩니다." },
    { card: null, say: "코드를 삭제하고 다시 작성합니다.", do: (v) => v.clearCode() },
    { say: "이전 값을 저장할 변수 was를 {1로|일로} 설정합니다.", do: (v) => v.type(`${HEAD}was = 1\n\n`, 35) },
    { say: "반복할 때마다 현재 값을 읽어 now에 저장합니다.", do: (v) => v.type("while True:\n    now = button.value()\n", 80) },
    { say: "방금 눌렸을 때만 LED의 상태를 변경합니다.", do: (v) => v.type("    if was == 1 and now == 0:\n        led.toggle()\n", 80) },
    { say: "그리고 {20밀리초|이십 밀리초}를 기다립니다.", do: (v) => v.type("        time.sleep_ms(20)\n", 80) },
    { say: "실제 버튼은 누르는 순간 금속 접점이 몇 밀리초 동안 붙었다 떨어졌다 합니다. 이것을 바운싱이라고 합니다. 한 번 눌러도 여러 번 누른 것으로 읽힐 수 있어서 잠깐 기다렸다가 다시 읽습니다. 시뮬레이터의 버튼에는 바운싱이 없지만 실제 보드에서는 이 줄이 꼭 필요합니다." },
    { say: "마지막으로 현재 값을 was에 저장합니다.", do: (v) => v.type("    was = now", 90) },
    { say: "이 줄은 if 안이 아니라 while 안에 있어야 합니다.", do: (v) => v.ringText("was = now") },

    { step: "실행", say: "실행합니다.", do: async (v) => { await v.ring(null); if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "한 번 누르면 켜지고", do: async (v) => { await v.tap("sw"); await v.lit("led"); } },
    { say: "다시 누르면 꺼집니다.", do: async (v) => { await v.tap("sw"); await v.lit("led", false); } },
    { say: "오래 누르고 있어도 한 번만 바뀝니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(2600); await v.lit("led"); await v.release(); } },

    { step: "디버깅", say: "마지막 줄의 들여쓰기를 잘못하면 어떻게 될까요?" },
    { say: "마지막 줄을 if 안으로 들여 쓰고", do: (v) => v.replace("    was = now", "        was = now") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "처음 누르면 켜집니다.", do: async (v) => { await v.tap("sw"); await v.lit("led"); } },
    { say: "그런데 그다음부터는 눌러도 꺼지지 않습니다.", do: async (v) => { await v.tap("sw"); await v.wait(500); await v.tap("sw"); await v.lit("led"); } },
    { say: "프로그램을 중지하고 변수의 값을 확인합니다.", do: async (v) => { await v.click(v.button("Ctrl+C")); await v.status("프로그램 끝"); } },
    { say: "콘솔에 now와 was를 입력합니다.", do: async (v) => { await v.console("now, was"); await v.printed("(1, 0)"); } },
    { say: "현재 값은 {1인데|일인데} was는 {0에서|영에서} 바뀌지 않았습니다.", do: (v) => v.ring(".side-console", 2800) },
    { say: "손을 뗀 것이 기록되지 않은 것입니다. was가 {1로|일로} 돌아오지 않으니 방금 눌렸다는 조건이 다시는 맞지 않습니다." },
    { say: "들여쓰기를 원래대로 수정하고", do: (v) => v.replace("        was = now", "    was = now") },
    { say: "실행하면 누를 때마다 바뀝니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); await v.tap("sw"); await v.lit("led"); await v.wait(500); await v.tap("sw"); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 2를 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 2\s*스탠드 스위치/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "짧게 눌러도, 오래 눌러도 한 번만 바뀝니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2400) },
    { step: null, full: { small: "정리", title: "스탠드 스위치", lines: ["이전 값과 현재 값을 비교해 방금 눌렸는지 찾는다", "바꾼 뒤 20밀리초를 기다려 바운싱을 피한다", "값이 의심스러우면 중지하고 콘솔에서 확인한다"] },
      say: "이전 값과 현재 값을 비교하면 방금 눌린 순간을 찾을 수 있습니다. 실제 버튼을 사용할 때는 바운싱도 잊지 마세요. 다음 실습에서는 버튼을 누르고 있는 시간을 측정합니다." },
  ],
};
