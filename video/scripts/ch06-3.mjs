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
  title: { small: "6장 · 실습 3", title: "길게 눌러야 켜지는 전원 버튼", lines: ["1초 이상 누르면 켜지고, 켜진 뒤에는 짧게 눌러 끕니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "스마트폰의 전원 버튼은 길게 눌러야 켜집니다. 가방 안에서 잘못 눌려 켜지는 일을 막기 위해서입니다. 이번 실습에서는 이런 버튼을 만듭니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품과 배선은 앞의 두 실습과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "검은 전선으로 GND를 연결하고", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED는 GP15에, 버튼은 GP17에 연결합니다.", do: async (v) => { await led.signal(v); await button.signal(v); } },

    { step: "코드", card: { code: "버튼이 눌리면", lines: ["LED가 켜져 있었다  →  끈다", "LED가 꺼져 있었다  →  1초 동안 누르고 있으면 켠다"] },
      say: "코드를 작성하기 전에 할 일부터 정리합니다. LED가 켜져 있었으면 누르는 순간 끕니다. 꺼져 있었으면 1초 동안 누르고 있어야 켭니다." },
    { card: null, say: "예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "핀을 준비합니다.", do: (v) => v.type(HEAD, 35) },
    { say: "버튼이 눌리면", do: (v) => v.type(PRESSED, 75) },
    { say: "LED가 켜져 있었는지 was_on에 기록하고 끕니다.", do: (v) => v.type(BEFORE, 75) },
    { say: "출력 핀에서도 value()의 괄호를 비우면 지금 켜져 있는지 알 수 있습니다.", do: (v) => v.ringText("led.value()") },
    { say: "이미 꺼져 있을 때 off()를 호출해도 문제없습니다." },
    { say: "누르기 시작한 시각은 start에 기록합니다.", do: async (v) => { await v.ring(null); await v.type(START, 80); } },
    { say: "누르고 있는 동안에는 지난 시간을 계속 측정합니다.", do: (v) => v.type(HELD, 60) },
    { say: "5장에서 두 LED의 박자를 만들 때와 같은 방법입니다." },
    { say: "{1000밀리초|천 밀리초}가 지났고 처음에 꺼져 있었으면 켭니다.", do: (v) => v.type(LONG, 75) },
    { say: "처음에 켜져 있었다면 아무리 오래 눌러도 다시 켜지지 않습니다.", do: (v) => v.ringText("not was_on") },
    { say: "끄려고 누른 버튼이 LED를 다시 켜는 일을 막는 조건입니다." },
    { say: "끝으로 기다리는 시간을 추가합니다.", do: async (v) => { await v.ring(null); await v.type(REST, 65); } },
    { say: "손을 떼면 안쪽 while이 끝납니다. 이때도 바운싱이 생길 수 있어서 {20밀리초|이십 밀리초}를 기다립니다." },

    { step: "실행", say: "실행합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "짧게 누르면 아무 일도 없습니다.", do: async (v) => { await v.tap("sw", 300); await v.wait(700); await v.lit("led", false); } },
    { say: "1초 넘게 누르고 있으면 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(700); await v.release(); } },
    { say: "손을 떼도 켜져 있습니다.", do: async (v) => { await v.wait(900); await v.lit("led"); } },
    { say: "다시 짧게 누르면 꺼집니다.", do: async (v) => { await v.tap("sw", 300); await v.lit("led", false); } },

    { step: "디버깅", say: "이번에는 시간의 단위를 착각한 경우입니다. 1초라고 생각하고 {1000 대신 1을|천 대신 일을} 입력했습니다." },
    { say: "숫자를 변경하고", do: (v) => v.replace("1000", "1") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.status("실행 중"); } },
    { say: "짧게 눌렀는데 바로 켜집니다.", do: async (v) => { await v.tap("sw", 300); await v.lit("led"); await v.ring(v.part("led"), 2000); } },
    { say: "오류는 없습니다. 기다리는 시간이 예상과 다르면 단위부터 확인하세요." },
    { say: "ticks_ms()는 밀리초 단위를 사용합니다.", do: (v) => v.ringText("held = time.ticks_diff(now, start)") },
    { say: "그래서 {1은 1초가 아니라 1000분의 1초입니다|일은 일 초가 아니라 천분의 일 초입니다}. 이름 끝에 붙은 {ms가|엠에스가} 밀리초라는 뜻입니다." },
    { say: "{1000으로|천으로} 다시 수정하고", do: async (v) => { await v.ring(null); await v.replace(">= 1 ", ">= 1000 "); } },
    { say: "실행하면 짧게 눌러서는 켜지지 않습니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); await v.tap("sw", 300); await v.wait(900); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 3을 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 3\s*길게 눌러야/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "네 항목 모두 통과했습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "길게 눌러야 켜지는 전원 버튼", lines: ["누르기 시작한 시각을 기록하고 지난 시간을 측정한다", "처음 상태를 저장해 한 번에 한 가지 일만 한다", "시간이 이상하면 초와 밀리초를 확인한다"] },
      say: "누르기 시작한 시각을 기록하면 얼마나 오래 눌렀는지 알 수 있습니다. 누르기 전에 켜져 있었는지도 함께 저장해 두세요. 다음 장에서는 버튼이 눌리는 순간을 놓치지 않는 인터럽트를 배웁니다." },
  ],
};
