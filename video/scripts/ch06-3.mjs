import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n\n";
const PRESSED = "while True:\n    if button.value() == 0:\n";
const BEFORE = "        was_on = led.value()\n        led.off()\n";
const START = "        start = time.ticks_ms()\n";
const HELD = "        while button.value() == 0:\n            now = time.ticks_ms()\n            held = time.ticks_diff(now, start)\n";
const LONG = "            if held >= 1000 and not was_on:\n                led.on()\n";
const REST = "            time.sleep_ms(10)\n        time.sleep_ms(20)\n    time.sleep_ms(10)";
const CODE = HEAD + PRESSED + BEFORE + START + HELD + LONG + REST;

export default {
  title: { small: "6장 · 실습 3", title: "길게 누르는 전원 버튼", lines: ["1초 이상 길게 누르면 켜지고, 켜진 상태에서는 짧게 눌러 끕니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "전자 제품의 전원 버튼은 대부분 길게 눌러야 켜집니다. 의도하지 않은 입력으로 전원이 켜지는 오동작을 방지하기 위해서입니다. 이번 실습에서는 짧게 누르기와 길게 누르기를 구분합니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품과 배선은 앞의 두 실습과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "검은색 점퍼선으로 GND를 연결하고", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED는 GP15에, 버튼은 GP17에 연결합니다.", do: async (v) => { await led.signal(v); await button.signal(v); } },

    { step: "코드", card: { code: "버튼을 눌렀을 때의 동작", lines: ["LED가 켜진 상태  →  바로 끈다", "LED가 꺼진 상태  →  1초 이상 누르면 켠다"] },
      say: "코드를 작성하기 전에 동작 조건부터 정리합니다. LED가 켜진 상태이면 누르는 순간 끕니다. 꺼진 상태이면 1초 이상 눌러야 켭니다." },
    { card: null, say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "출력 핀과 입력 핀을 설정합니다.", do: (v) => v.type(HEAD, 35) },
    { say: "버튼 입력이 LOW이면", do: (v) => v.type(PRESSED, 75) },
    { say: "LED의 현재 상태를 was_on에 저장하고 끕니다.", do: (v) => v.type(BEFORE, 75) },
    { say: "출력 핀에서 value()를 인자 없이 호출하면 현재 출력 상태를 반환합니다.", do: (v) => v.ringText("led.value()") },
    { say: "이미 LOW인 핀에 off()를 호출해도 상태는 변하지 않습니다." },
    { say: "버튼을 누른 시각은 start에 저장합니다.", do: async (v) => { await v.ring(null); await v.type(START, 80); } },
    { say: "누르고 있는 동안에는 경과 시간을 계속 계산합니다.", do: (v) => v.type(HELD, 60) },
    { say: "5장에서 두 LED의 주기를 제어할 때 사용한 방법과 같습니다." },
    { say: "{1000밀리초|천 밀리초}가 경과했고 이전 상태가 꺼짐이면 LED를 켭니다.", do: (v) => v.type(LONG, 75) },
    { say: "이전 상태가 켜짐이면 계속 눌러도 다시 켜지지 않습니다.", do: (v) => v.ringText("not was_on") },
    { say: "끄기 위한 입력이 길게 누르기로 처리되는 것을 방지하는 조건입니다." },
    { say: "마지막으로 지연을 추가합니다.", do: async (v) => { await v.ring(null); await v.type(REST, 65); } },
    { say: "버튼을 떼면 안쪽 while 루프가 종료됩니다. 뗄 때도 채터링이 발생하므로 {20밀리초|이십 밀리초} 지연으로 디바운싱합니다." },

    { step: "실행", say: "실행합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "짧게 누르면 LED가 켜지지 않습니다.", do: async (v) => { await v.tap("sw", 300); await v.wait(700); await v.lit("led", false); } },
    { say: "1초 이상 누르고 있으면 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(700); await v.release(); } },
    { say: "버튼을 떼도 켜진 상태를 유지합니다.", do: async (v) => { await v.wait(900); await v.lit("led"); } },
    { say: "다시 짧게 누르면 꺼집니다.", do: async (v) => { await v.tap("sw", 300); await v.lit("led", false); } },

    { step: "디버깅", say: "이번에는 시간의 단위를 혼동한 경우입니다. 1초를 뜻하는 {1000 대신 1을|천 대신 일을} 입력했습니다." },
    { say: "비교하는 값을 변경하고", do: (v) => v.replace("1000", "1") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "짧게 눌렀는데 바로 켜집니다.", do: async (v) => { await v.tap("sw", 300); await v.lit("led"); await v.ring(v.part("led"), 2000); } },
    { say: "예외는 발생하지 않습니다. 동작 시간이 예상과 다르면 단위부터 확인하세요." },
    { say: "ticks_ms()와 ticks_diff()의 단위는 밀리초입니다.", do: (v) => v.ringText("held = time.ticks_diff(now, start)") },
    { say: "그래서 {1은 1초가 아니라 1000분의 1초입니다|일은 일 초가 아니라 천분의 일 초입니다}. 함수 이름의 {ms가|엠에스가} 밀리초를 뜻합니다." },
    { say: "{1000으로|천으로} 다시 수정하고", do: async (v) => { await v.ring(null); await v.replace(">= 1 ", ">= 1000 "); } },
    { say: "실행하면 짧게 눌러서는 켜지지 않습니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); await v.tap("sw", 300); await v.wait(900); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 3을 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 3\s*길게 누르는/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "네 항목 모두 통과했습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "길게 누르는 전원 버튼", lines: ["버튼을 누른 시각을 저장하고 경과 시간을 계산한다", "누르기 전의 상태를 저장해 켜기와 끄기를 구분한다", "동작 시간이 다르면 초와 밀리초 단위를 확인한다"] },
      say: "버튼을 누른 시각을 저장하고 경과 시간을 계산하면 짧게 누르기와 길게 누르기를 구분할 수 있습니다. 다음 장에서는 버튼 입력에 즉시 반응하는 인터럽트를 배웁니다." },
  ],
};
