import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n\ncount = 0\n\n";
const DEF = "def pressed(pin):\n    global count\n    count += 1\n\n";
const IRQ = "button.irq(handler=pressed,\n           trigger=Pin.IRQ_FALLING)\n\n";
const LOOP = "while True:\n    print(\"누른 횟수:\", count)\n    time.sleep(1)";
const CODE = HEAD + DEF + IRQ + LOOP;
const POLL = "while True:\n    if button.value() == 0:\n        count += 1\n    print(\"누른 횟수:\", count)\n    time.sleep(1)";

/** Presses while the program sleeps: right after a new line in the console. */
const inSleep = async (v, times = 1) => {
  const text = () => v.page.getByTestId("console-text").textContent();
  await v.hover(v.part("sw"));
  for (let i = 0; i < times; i++) {
    const before = await text();
    while ((await text()) === before) await new Promise((r) => setTimeout(r, 15));
    await v.tap("sw", 60);
  }
};

export default {
  title: { small: "7장 · 실습 1", title: "바빠도 놓치지 않는 카운터", lines: ["1초씩 지연하는 프로그램에서 버튼을 누른 횟수를 누락 없이 셉니다."] },
  teaches: ["irq", "IRQ_FALLING"],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 인터럽트를 사용합니다. 프로그램이 1초씩 지연하는 동안에도 버튼 입력을 누락하지 않는 카운터를 만듭니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "부품과 배선은 6장과 같습니다." },
    { say: "LED와 저항을 추가하고", do: (v) => led.parts(v) },
    { say: "택트 스위치를 꽂습니다.", do: (v) => button.parts(v) },

    { step: "배선", say: "검은색 점퍼선으로 GND를 연결하고", do: async (v) => { await v.nothing(); await v.color("#212121"); await led.ground(v); await button.ground(v); } },
    { say: "LED는 GP15에, 버튼은 GP17에 연결합니다.", do: async (v) => { await led.signal(v); await button.signal(v); } },

    { step: "코드", say: "먼저 6장에서 배운 방법으로 작성합니다." },
    { say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "핀을 설정한 다음 횟수를 저장할 변수 count를 {0으로|영으로} 초기화합니다.", do: (v) => v.type(HEAD, 40) },
    { say: "버튼 입력이 LOW이면 count를 {1|일} 증가시킵니다.", do: (v) => v.type("while True:\n    if button.value() == 0:\n        count += 1\n", 75) },
    { say: "횟수를 출력하고 1초 지연합니다.", do: (v) => v.type("    print(\"누른 횟수:\", count)\n    time.sleep(1)", 75) },

    { step: "실행", say: "실행합니다.", do: async (v) => { if ((await v.code()) !== HEAD + POLL) throw new Error(await v.code()); await v.run(); await v.printed("누른 횟수: 0"); } },
    { say: "버튼을 짧게 세 번 누릅니다.", do: (v) => inSleep(v, 3) },
    { say: "그런데 횟수는 계속 {0입니다|영입니다}.", do: async (v) => { await v.ring(".side-console", 2600); if (/누른 횟수: [1-9]/.test(await v.page.getByTestId("console-text").textContent())) throw new Error("a press was counted"); } },
    { say: "버튼의 상태는 1초에 한 번만 읽습니다. 나머지 시간은 sleep()이 블로킹하고 있으므로 그 사이의 입력은 검출되지 않습니다. 이렇게 프로그램이 입력을 주기적으로 읽는 방식을 폴링이라고 합니다." },
    { card: { code: "인터럽트(interrupt)", lines: ["핀에서 엣지가 발생하면 실행 중인 프로그램을 잠시 중단하고", "등록해 둔 함수(인터럽트 핸들러)를 실행한 뒤", "중단한 위치로 돌아가 계속 실행한다"] },
      say: "인터럽트는 반대로 하드웨어가 입력을 감시합니다. 핀에서 엣지가 발생하면 실행 중인 프로그램을 잠시 중단하고 등록해 둔 함수를 실행합니다. 함수가 끝나면 중단한 위치부터 계속 실행합니다. 이 함수를 인터럽트 핸들러라고 합니다." },

    { step: "코드", card: null, say: "코드를 삭제하고 다시 작성합니다.", do: (v) => v.clearCode() },
    { say: "핀과 변수의 설정은 같습니다.", do: (v) => v.type(HEAD, 25) },
    { say: "인터럽트가 발생했을 때 실행할 함수 pressed를 정의합니다.", do: (v) => v.type("def pressed(pin):\n", 90) },
    { say: "매개변수 {pin에는|핀에는} 인터럽트가 발생한 핀 객체가 전달됩니다.", do: (v) => v.ringText("pin)") },
    { say: "global은 함수 안에서 전역 변수 count를 변경하겠다는 선언입니다.", do: async (v) => { await v.ring(null); await v.type("    global count\n", 90); } },
    { say: "그리고 count를 {1|일} 증가시킵니다.", do: (v) => v.type("    count += 1\n\n", 90) },
    { say: "이 함수를 버튼 핀의 인터럽트 핸들러로 등록합니다.", do: (v) => v.type(IRQ, 75) },
    { card: { code: "button.irq(handler=pressed, trigger=Pin.IRQ_FALLING)", lines: ["handler  인터럽트가 발생하면 호출할 함수", "trigger  인터럽트가 발생하는 조건", "Pin.IRQ_FALLING  하강 엣지", "Pin.IRQ_RISING  상승 엣지"] },
      say: "irq()는 핀의 인터럽트를 설정합니다. handler에는 호출할 함수를, trigger에는 인터럽트가 발생하는 조건을 지정합니다. IRQ_FALLING은 하강 엣지, 즉 풀업된 버튼을 누르는 순간입니다. 함수 이름 뒤에는 괄호를 붙이지 않습니다. 괄호를 붙이면 함수를 등록하지 않고 그 자리에서 호출합니다." },
    { card: null, say: "주 프로그램은 횟수를 출력하고 1초 지연하는 일만 합니다.", do: (v) => v.type(LOOP, 70) },

    { step: "실행", say: "실행하고", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.printed("누른 횟수: 0"); } },
    { say: "같은 방법으로 짧게 세 번 누릅니다.", do: (v) => inSleep(v, 3) },
    { say: "이번에는 {3회가|삼 회가} 모두 출력됩니다.", do: async (v) => { await v.printed("누른 횟수: 3"); await v.ring(".side-console", 2600); } },
    { say: "sleep()으로 지연하는 동안에도 하강 엣지가 발생할 때마다 핸들러가 호출되었습니다." },

    { step: "디버깅", say: "이번에는 global 선언이 누락된 경우입니다." },
    { say: "global이 있는 줄을 삭제하고", do: async (v) => { await v.replace("    global count", ""); await v.page.keyboard.press("Backspace"); } },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.wait(600); } },
    { say: "버튼을 누르면 콘솔에 예외가 출력됩니다.", do: async (v) => { await inSleep(v); await v.printed("NameError"); await v.ring(".side-console", 3000); } },
    { say: "Traceback을 보면 예외가 발생한 곳은 pressed 함수입니다. 함수 안에서 변수에 값을 대입하면 파이썬은 그 변수를 지역 변수로 처리합니다. 지역 변수 count에는 아직 값이 없어서 {1을|일을} 더할 수 없습니다." },
    { say: "주 프로그램은 계속 실행되므로 출력만 보면 원인을 놓치기 쉽습니다.", do: (v) => v.wait(1500) },
    { say: "global 선언을 다시 추가하고", do: (v) => v.replace("    count += 1", "    global count\n    count += 1") },
    { say: "실행하면 누른 횟수가 정상적으로 증가합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.wait(800); await inSleep(v, 2); await v.printed("누른 횟수: 2"); } },
    { say: "실제 버튼에서는 채터링 때문에 한 번 눌러도 인터럽트가 여러 번 발생할 수 있습니다. 이때는 핸들러에서 지난 인터럽트와의 시간 간격을 확인해, 너무 짧으면 무시하는 디바운싱을 추가합니다." },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 7장의 실습 1을 선택합니다.", do: (v) => v.openBook("인터럽트", /실습 1\s*바빠도 놓치지/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "짧게 누른 여섯 번을 모두 셌습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "바빠도 놓치지 않는 카운터", lines: ["폴링은 지연하는 동안의 입력을 검출하지 못한다", "irq()로 하강 엣지에서 호출할 핸들러를 등록한다", "핸들러에서 전역 변수를 변경하려면 global로 선언한다"] },
      say: "인터럽트를 사용하면 프로그램이 지연하는 동안에도 입력을 누락하지 않습니다. 다음 실습에서는 인터럽트로 반응 속도를 측정합니다." },
  ],
};
