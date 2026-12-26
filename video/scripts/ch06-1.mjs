import { button, led } from "../circuits.mjs";

const HEAD = "from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n\n";
const CODE = `${HEAD}while True:\n    led.value(not button.value())\n    time.sleep_ms(10)`;
/** Takes hold of the end of the button's blue wire and drops it in another hole. */
const replug = async (v, from, to) => {
  const a = await v.pinAt("j13");
  const b = await v.pinAt("j45");
  const step = (b.x - a.x) / 32;
  await v.clickAt(a.x + step * 16, a.y + step);
  await v.drag(await v.pinAt(from), await v.pinAt(to), 1100);
  await v.nothing();
};

export default {
  title: { small: "6장 · 실습 1", title: "누르는 동안만", lines: ["버튼을 누르고 있는 동안만 LED를 켭니다."] },
  teaches: ["IN", "PULL_UP", "value", "sleep_ms"],
  code: CODE,
  steps: [
    { say: "지금까지는 피코가 LED를 켜고 끄기만 했습니다. 이번 실습에서는 버튼을 눌러 피코에 신호를 보냅니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항을 4장과 같은 위치에 배치합니다.", do: (v) => led.parts(v) },
    { say: "이번에 새로 사용할 부품은 택트 스위치입니다.", do: (v) => v.add("택트 스위치", "sw") },
    { say: "브레드보드 가운데 홈에 걸쳐 꽂습니다.", do: (v) => v.plug("sw", "1a", "e10") },
    { say: "다리가 네 개인데 위쪽 두 개는 처음부터 서로 연결되어 있고, 아래쪽 두 개도 그렇습니다. 버튼을 누르면 위쪽과 아래쪽이 연결됩니다." },
    { say: "홈에 걸쳐 꽂아야 위쪽과 아래쪽이 나뉩니다.", do: async (v) => { await v.nothing(); await v.ring(v.part("sw"), 2600); } },

    { step: "배선", say: "LED부터 배선합니다." },
    { say: "GND는 검은 전선으로", do: async (v) => { await v.color("#212121"); await led.ground(v); } },
    { say: "신호는 주황색 전선으로 GP15에 연결합니다.", do: (v) => led.signal(v) },
    { say: "이제 버튼입니다." },
    { say: "위쪽 다리는 GND에 연결합니다.", do: async (v) => { await v.color("#212121"); await button.ground(v); } },
    { say: "아래쪽 다리는 파란색 전선으로 GP17에 연결합니다.", do: (v) => button.signal(v) },
    { say: "버튼을 누르면 GP17이 GND와 연결되어 {0 V|영 볼트}가 됩니다. 누르지 않을 때는 GP17에 아무것도 연결되지 않습니다. 이때의 전압은 코드에서 정해 줍니다." },

    { step: "코드", say: "예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "앞부분을 전과 같이 작성합니다.", do: (v) => v.type("from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n", 50) },
    { say: "{17번|십칠 번} 핀은 입력으로 준비합니다.", do: (v) => v.type("button = Pin(17, Pin.IN, Pin.PULL_UP)\n\n", 90) },
    { card: { code: "Pin(17, Pin.IN, Pin.PULL_UP)", lines: ["Pin.IN  입력. 핀의 전압을 읽는다", "Pin.PULL_UP  아무것도 연결되지 않으면 3.3 V로 만든다"] },
      say: "Pin.IN은 핀을 입력으로 사용한다는 뜻입니다. Pin.PULL_UP은 피코 안에 있는 저항으로 핀을 {3.3 V|삼점삼 볼트}에 연결합니다. 이것을 풀업이라고 합니다. 풀업이 없으면 누르지 않았을 때의 값이 정해지지 않아 불규칙하게 바뀔 수 있습니다." },
    { card: null, say: "먼저 버튼의 값을 {0.1초|영점일 초}마다 출력해 봅니다.", do: (v) => v.type("while True:\n    print(button.value())\n    time.sleep_ms(100)", 80) },
    { card: { code: "button.value()    led.value(값)", lines: ["value()  핀을 읽는다. 0 또는 1", "value(값)  0이면 끄고 1이면 켠다", "time.sleep_ms(100)  100밀리초 = 0.1초 기다린다"] },
      say: "value()는 괄호를 비우면 핀의 값을 읽습니다. {0|영} 아니면 {1|일}입니다. 괄호 안에 값을 입력하면 핀을 켜거나 끕니다. sleep_ms()에는 기다리는 시간을 밀리초로 입력합니다." },

    { card: null, step: "실행", say: "실행하면 콘솔에 {1이|일이} 계속 출력됩니다.", do: async (v) => { await v.run(); await v.printed(/1\n1\n/); await v.ring(".side-console", 2400); } },
    { say: "버튼을 누르고 있으면 {0으로|영으로} 바뀝니다.", do: async (v) => { await v.press("sw"); await v.printed(/0\n0\n/); await v.wait(2400); } },
    { say: "손을 떼면 다시 {1입니다|일입니다}.", do: async (v) => { await v.release(); await v.printed(/0\n1\n/); await v.wait(900); } },
    { say: "눌렀을 때가 {0이라서|영이라서} 처음에는 혼동하기 쉽습니다. 풀업을 사용하면 누르지 않을 때가 {1, 누를 때가 0입니다|일, 누를 때가 영입니다}." },
    { say: "이제 이 값으로 LED를 켭니다. LED는 {1일 때|일일 때} 켜지니 버튼 값을 반전해야 합니다." },
    { say: "출력하던 줄을 변경하고", do: (v) => v.replace("print(button.value())", "led.value(not button.value())") },
    { say: "기다리는 시간도 {10밀리초|십 밀리초}로 줄입니다.", do: (v) => v.replace("100", "10") },
    { say: "not은 참과 거짓을 반전합니다. {0은 1로, 1은 0으로|영은 일로, 일은 영으로} 바뀐다고 생각하면 됩니다." },
    { say: "실행하고", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "버튼을 누르고 있으면 LED가 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(1800); } },
    { say: "손을 떼면 바로 꺼집니다.", do: async (v) => { await v.release(); await v.lit("led", false); } },

    { step: "디버깅", say: "흔한 실수를 두 가지 해 보겠습니다." },
    { say: "먼저 not을 삭제하고", do: (v) => v.replace("not button", "button") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("led"); } },
    { say: "누르지 않았는데 LED가 켜져 있습니다.", do: (v) => v.ring(v.part("led"), 2400) },
    { say: "버튼을 누르면 오히려 꺼집니다.", do: async (v) => { await v.press("sw"); await v.lit("led", false); await v.wait(3000); await v.release(); await v.lit("led"); } },
    { say: "동작이 반대라면 {0과 1을|영과 일을} 거꾸로 생각한 것입니다." },
    { say: "not을 다시 입력합니다.", do: async (v) => { await v.replace("button.value())", "not button.value())"); if ((await v.code()) !== CODE) throw new Error(await v.code()); } },
    { say: "두 번째는 배선 실수입니다. 버튼의 다리를 잘못 선택하는 경우입니다." },
    { say: "파란 전선을 아래쪽 다리 대신 위쪽 다리에 연결하고", do: (v) => replug(v, "j13", "d13") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("led"); } },
    { say: "버튼을 누르지 않아도 LED가 계속 켜져 있습니다.", do: (v) => v.ring(v.part("led"), 2600) },
    { say: "위쪽 두 다리는 처음부터 연결되어 있습니다. 그래서 GP17이 GND에 바로 연결됐고 피코는 버튼이 계속 눌린 것으로 읽습니다." },
    { say: "전선을 아래쪽 다리에 다시 연결하고", do: (v) => replug(v, "d13", "j13") },
    { say: "다시 눌러 보면 제대로 동작합니다.", do: async (v) => { await v.lit("led", false); await v.press("sw"); await v.lit("led"); await v.wait(900); await v.release(); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 1을 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 1\s*누르는 동안만/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "시뮬레이터가 버튼을 직접 눌러 보며 채점합니다. 두 항목 모두 통과했습니다." },
    { step: null, full: { small: "정리", title: "누르는 동안만", lines: ["버튼은 Pin.IN과 Pin.PULL_UP으로 준비한다", "누르지 않으면 1, 누르면 0", "계속 눌린 것으로 읽으면 버튼의 다리를 확인한다"] },
      say: "버튼은 입력으로 준비하고 풀업을 사용합니다. 누르면 {0입니다|영입니다}. 다음 실습에서는 한 번 누를 때마다 LED를 켜고 끕니다." },
  ],
};
