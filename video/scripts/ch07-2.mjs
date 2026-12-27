import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\nimport random\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n\n";
const VAR = "pressed_at = None\n\n";
const DEF = "def pressed(pin):\n    global pressed_at\n";
const ONCE = "    if pressed_at is None:\n        pressed_at = time.ticks_ms()\n\n";
const DELAY = "time.sleep_ms(random.randint(1000, 3000))\n";
const START = "start = time.ticks_ms()";
const ON = `led.on()\n${START}\n`;
const IRQ = "button.irq(handler=pressed,\n           trigger=Pin.IRQ_FALLING)\n\n";
const WAIT = "while pressed_at is None:\n    time.sleep_ms(10)\n\n";
const PRINT = "ms = time.ticks_diff(pressed_at, start)\nprint(\"반응 속도:\", ms, \"ms\")";
const CODE = HEAD + VAR + DEF + ONCE + DELAY + ON + IRQ + WAIT + PRINT;

/** Runs, and presses the button as soon as the LED is on. Returns the ms it printed. */
const react = async (v) => {
  await v.run();
  await v.hover(v.part("sw"));
  await v.lit("led");
  await v.tap("sw", 120);
  await v.printed(/반응 속도: \d+ ms/);
  return Number((await v.page.getByTestId("console-text").textContent()).match(/반응 속도: (\d+) ms(?![\s\S]*반응 속도)/)[1]);
};

export default {
  title: { small: "7장 · 실습 2", title: "반응 속도 측정", lines: ["LED가 켜진 뒤 버튼을 누를 때까지의 시간을 밀리초 단위로 측정합니다."] },
  teaches: ["random", "randint"],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 반응 속도 측정기를 만듭니다. LED가 켜지는 순간부터 버튼을 누를 때까지의 시간을 밀리초 단위로 측정합니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품과 배선은 지난 실습과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "검은색 점퍼선으로 GND를 연결하고", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED는 GP15에, 버튼은 GP17에 연결합니다.", do: async (v) => { await led.signal(v); await button.signal(v); } },

    { step: "코드", card: { code: "반응 속도 측정 순서", lines: ["1. 1~3초 사이의 임의의 시간 동안 대기한다", "2. LED를 켜고 시각을 저장한다", "3. 버튼 인터럽트에서 누른 시각을 저장한다", "4. 두 시각의 차이를 출력한다"] },
      say: "코드를 작성하기 전에 동작 순서부터 정리합니다. 임의의 시간 동안 대기한 뒤 LED를 켜고 시각을 저장합니다. 버튼을 누른 시각은 인터럽트에서 저장하고, 두 시각의 차이를 출력합니다." },
    { card: null, say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "모듈을 임포트하고 핀을 설정합니다.", do: (v) => v.type(HEAD, 40) },
    { say: "이번에는 random 모듈도 필요합니다.", do: (v) => v.ringText("import random") },
    { say: "버튼을 누른 시각을 저장할 변수를 None으로 초기화합니다.", do: async (v) => { await v.ring(null); await v.type(VAR, 90); } },
    { say: "None은 값이 없다는 뜻이고, 아직 버튼을 누르지 않은 상태를 나타냅니다." },
    { say: "인터럽트 핸들러를 정의하고 전역 변수를 선언합니다.", do: (v) => v.type(DEF, 80) },
    { say: "누른 시각이 None일 때만 현재 시각을 저장합니다.", do: (v) => v.type(ONCE, 70) },
    { say: "이 조건이 있으면 첫 번째 하강 엣지의 시각만 저장됩니다. 채터링이나 두 번째 누르기가 측정값을 덮어쓰지 않습니다." },
    { say: "이제 임의의 시간 동안 대기합니다.", do: (v) => v.type(DELAY, 80) },
    { card: { code: "random.randint(1000, 3000)", lines: ["random  난수를 생성하는 모듈", "randint(최솟값, 최댓값)  범위 안의 정수 하나를 반환한다", "두 값도 범위에 포함된다"] },
      say: "random은 난수를 생성하는 모듈이고, randint()는 두 값 사이의 정수 하나를 반환합니다. 여기서는 {1000에서 3000|천에서 삼천} 사이이므로 1초에서 3초까지 지연합니다. 대기 시간이 매번 같으면 예측해서 누를 수 있으므로 난수를 사용합니다." },
    { card: null, say: "LED를 켜고 바로 시각을 저장합니다.", do: (v) => v.type(ON, 90) },
    { say: "그다음에 인터럽트를 등록합니다.", do: (v) => v.type(IRQ, 65) },
    { say: "인터럽트를 LED보다 먼저 등록하면 대기 중에 누른 입력도 저장됩니다. 그래서 LED를 켠 다음에 등록합니다." },
    { say: "주 프로그램은 버튼을 누를 때까지 반복해서 대기합니다.", do: (v) => v.type(WAIT, 80) },
    { say: "마지막으로 두 시각의 차이를 계산해 출력합니다.", do: (v) => v.type(PRINT, 65) },
    { say: "주 프로그램은 {10밀리초|십 밀리초}마다 확인하지만 측정값에는 영향이 없습니다. 누른 시각은 인터럽트 핸들러가 이미 저장했기 때문입니다. 핸들러는 짧을수록 좋으므로 시각만 저장하고, 계산과 출력은 주 프로그램에서 처리합니다." },

    { step: "실행", say: "실행하고 LED가 켜지면 바로 버튼을 누릅니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); const ms = await react(v); if (ms > 1000) throw new Error(`${ms} ms`); } },
    { say: "반응 속도가 밀리초 단위로 출력됩니다.", do: (v) => v.ring(".side-console", 2800) },
    { say: "다시 실행하면 LED가 켜지는 시점이 달라집니다.", do: async (v) => { const ms = await react(v); if (ms > 1000) throw new Error(`${ms} ms`); } },

    { step: "디버깅", say: "이번에는 시작 시각을 저장하는 위치가 잘못된 경우입니다." },
    { say: "시작 시각을 저장하는 줄을 삭제하고", do: async (v) => { await v.replace(START, ""); await v.page.keyboard.press("Backspace"); } },
    { say: "지연하는 줄의 앞에 입력합니다.", do: (v) => v.replace(DELAY.trim(), `${START}\n${DELAY.trim()}`) },
    { say: "실행하고 같은 방법으로 누릅니다.", do: async (v) => { const ms = await react(v); if (ms < 1000) throw new Error(`${ms} ms`); } },
    { say: "바로 눌렀는데 1초가 넘는 값이 출력됩니다.", do: (v) => v.ring(".side-console", 3000) },
    { say: "예외가 발생하지 않는 오류이므로 측정값이 타당한지 직접 판단해야 합니다. 사람의 반응 속도는 보통 {0.2초에서 0.3초|영점이 초에서 영점삼 초} 정도입니다." },
    { say: "측정값이 지나치게 크면 시작 시각을 저장한 위치부터 확인합니다.", do: (v) => v.ringText(START) },
    { say: "지연하기 전에 저장했으므로 임의의 대기 시간까지 측정값에 포함되었습니다." },
    { say: "잘못된 위치의 줄을 삭제하고", do: async (v) => { await v.ring(null); await v.replace(START, ""); await v.page.keyboard.press("Backspace"); } },
    { say: "LED를 켜는 줄 바로 다음으로 옮깁니다.", do: async (v) => { await v.replace("led.on()", `led.on()\n${START}`); if ((await v.code()) !== CODE) throw new Error(await v.code()); } },
    { say: "실행하면 반응 속도가 정상적으로 측정됩니다.", do: async (v) => { const ms = await react(v); if (ms > 1000) throw new Error(`${ms} ms`); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 7장의 실습 2를 선택합니다.", do: (v) => v.openBook("인터럽트", /실습 2\s*반응 속도 측정/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "LED가 켜진 시점과 측정한 시간이 모두 조건을 만족합니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "반응 속도 측정", lines: ["누른 시각은 인터럽트 핸들러에서 저장한다", "핸들러는 짧게 작성하고 계산과 출력은 주 프로그램에서 처리한다", "측정값이 타당한지 확인하고 시작 시각의 위치를 점검한다"] },
      say: "인터럽트 핸들러에서 시각을 저장하면 주 프로그램의 지연과 관계없이 정확한 시간을 측정할 수 있습니다. 다음 장에서는 시간을 다루는 방법과 타이머를 배웁니다." },
  ],
};
