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
  title: { small: "6장 · 실습 1", title: "버튼을 누르는 동안 LED 켜기", lines: ["버튼의 디지털 입력을 읽어, 누르고 있는 동안만 LED를 켭니다."] },
  teaches: ["IN", "PULL_UP", "value", "sleep_ms"],
  code: CODE,
  steps: [
    { say: "지금까지는 GPIO를 출력으로만 사용했습니다. 이번 실습에서는 GPIO를 입력 모드로 설정해 버튼의 상태를 읽습니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항을 4장과 같은 위치에 배치합니다.", do: (v) => led.parts(v) },
    { say: "이번에는 택트 스위치를 추가합니다.", do: (v) => v.add("택트 스위치", "sw") },
    { say: "브레드보드 가운데 홈에 걸쳐 꽂습니다.", do: (v) => v.plug("sw", "1a", "e10") },
    { say: "택트 스위치는 단자가 네 개입니다. 위쪽 두 단자와 아래쪽 두 단자는 내부에서 각각 연결되어 있습니다. 버튼을 누르면 접점이 닫혀 위쪽과 아래쪽이 도통됩니다." },
    { say: "홈에 걸쳐 꽂아야 위쪽과 아래쪽 단자가 분리됩니다.", do: async (v) => { await v.nothing(); await v.ring(v.part("sw"), 2600); } },

    { step: "배선", say: "LED부터 배선합니다." },
    { say: "GND는 검은색 점퍼선으로", do: async (v) => { await v.color("#212121"); await led.ground(v); } },
    { say: "신호선은 주황색으로 GP15에 연결합니다.", do: (v) => led.signal(v) },
    { say: "다음은 버튼입니다." },
    { say: "위쪽 단자는 GND에 연결합니다.", do: async (v) => { await v.color("#212121"); await button.ground(v); } },
    { say: "아래쪽 단자는 파란색 점퍼선으로 GP17에 연결합니다.", do: (v) => button.signal(v) },
    { say: "버튼을 누르면 GP17이 GND와 연결되어 LOW가 됩니다. 버튼을 떼면 GP17은 어디에도 연결되지 않은 플로팅 상태입니다. 플로팅 상태에서는 입력값이 불안정하므로 풀업 저항이 필요합니다." },

    { step: "코드", say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "임포트와 LED 출력 핀 설정은 전과 같습니다.", do: (v) => v.type("from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n", 50) },
    { say: "GP17은 내장 풀업 저항을 사용하는 입력 모드로 설정합니다.", do: (v) => v.type("button = Pin(17, Pin.IN, Pin.PULL_UP)\n\n", 90) },
    { card: { code: "Pin(17, Pin.IN, Pin.PULL_UP)", lines: ["Pin.IN  입력 모드. 핀의 논리 레벨을 읽는다", "Pin.PULL_UP  내장 풀업 저항을 활성화한다"] },
      say: "Pin.IN은 핀을 입력 모드로 설정합니다. Pin.PULL_UP은 칩에 내장된 풀업 저항을 활성화합니다. 풀업 저항은 핀을 {3.3 V|삼점삼 볼트}로 끌어올려, 버튼을 누르지 않았을 때 HIGH를 유지합니다." },
    { card: null, say: "먼저 버튼의 입력값을 {100밀리초|백 밀리초}마다 콘솔에 출력합니다.", do: (v) => v.type("while True:\n    print(button.value())\n    time.sleep_ms(100)", 80) },
    { card: { code: "button.value()    led.value(값)", lines: ["value()  논리 레벨을 반환한다. LOW는 0, HIGH는 1", "value(값)  0이면 LOW, 1이면 HIGH를 출력한다", "time.sleep_ms(100)  100 ms 지연"] },
      say: "value()를 인자 없이 호출하면 핀의 논리 레벨을 반환합니다. LOW는 {0|영}, HIGH는 {1|일}입니다. 인자를 전달하면 그 값을 핀에 출력합니다. sleep_ms()는 밀리초 단위로 지연합니다." },

    { card: null, step: "실행", say: "실행하면 콘솔에 {1이|일이} 계속 출력됩니다.", do: async (v) => { await v.run(); await v.printed(/1\n1\n/); await v.ring(".side-console", 2400); } },
    { say: "버튼을 누르고 있으면 {0이|영이} 출력됩니다.", do: async (v) => { await v.press("sw"); await v.printed(/0\n0\n/); await v.wait(2400); } },
    { say: "버튼을 떼면 다시 {1이|일이} 출력됩니다.", do: async (v) => { await v.release(); await v.printed(/0\n1\n/); await v.wait(900); } },
    { say: "이처럼 눌렀을 때 LOW가 되는 방식을 액티브 로우라고 합니다. 풀업 저항을 사용하는 버튼 회로는 대부분 액티브 로우입니다." },
    { say: "이제 이 입력값으로 LED를 제어합니다. LED는 HIGH에서 켜지므로 버튼의 값을 논리 반전해야 합니다." },
    { say: "print() 줄을 LED 출력으로 변경하고", do: (v) => v.replace("print(button.value())", "led.value(not button.value())") },
    { say: "버튼을 읽는 주기도 {10밀리초|십 밀리초}로 줄입니다.", do: (v) => v.replace("100", "10") },
    { say: "not은 논리 부정 연산자입니다. {0은 True, 1은 False|영은 트루, 일은 폴스}가 되고, 핀에는 각각 HIGH와 LOW로 출력됩니다." },
    { say: "실행하고", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.status("실행 중"); } },
    { say: "버튼을 누르고 있으면 LED가 켜집니다.", do: async (v) => { await v.press("sw"); await v.lit("led"); await v.wait(1800); } },
    { say: "버튼을 떼면 꺼집니다.", do: async (v) => { await v.release(); await v.lit("led", false); } },

    { step: "디버깅", say: "이번에는 오류 두 가지를 디버깅합니다." },
    { say: "첫 번째로 not을 삭제하고", do: (v) => v.replace("not button", "button") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("led"); } },
    { say: "버튼을 누르지 않았는데 LED가 켜져 있습니다.", do: (v) => v.ring(v.part("led"), 2400) },
    { say: "버튼을 누르면 LED가 꺼집니다.", do: async (v) => { await v.press("sw"); await v.lit("led", false); await v.wait(3000); await v.release(); await v.lit("led"); } },
    { say: "동작이 반대이면 액티브 로우 입력을 반전하지 않은 것입니다." },
    { say: "not을 다시 입력합니다.", do: async (v) => { await v.replace("button.value())", "not button.value())"); if ((await v.code()) !== CODE) throw new Error(await v.code()); } },
    { say: "두 번째는 배선 오류입니다. 신호선을 버튼의 다른 단자에 연결한 경우입니다." },
    { say: "신호선을 아래쪽 단자 대신 위쪽 단자에 연결하고", do: (v) => replug(v, "j13", "d13") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("led"); } },
    { say: "버튼을 누르지 않아도 LED가 계속 켜져 있습니다.", do: (v) => v.ring(v.part("led"), 2600) },
    { say: "위쪽 두 단자는 내부에서 연결되어 있습니다. 그래서 GP17이 GND에 직접 연결되어 항상 LOW로 읽힙니다." },
    { say: "신호선을 아래쪽 단자에 다시 연결하고", do: (v) => replug(v, "d13", "j13") },
    { say: "버튼을 누르면 정상적으로 동작합니다.", do: async (v) => { await v.lit("led", false); await v.press("sw"); await v.lit("led"); await v.wait(900); await v.release(); await v.lit("led", false); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 6장의 실습 1을 선택합니다.", do: (v) => v.openBook("디지털 입력", /실습 1\s*버튼을 누르는 동안/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "시뮬레이터가 버튼 입력을 넣고 LED의 출력을 확인합니다. 두 항목 모두 통과했습니다." },
    { step: null, full: { small: "정리", title: "버튼을 누르는 동안 LED 켜기", lines: ["버튼은 내장 풀업을 사용하는 입력 모드로 설정한다", "풀업 회로는 액티브 로우: 누르면 0, 떼면 1", "항상 LOW이면 버튼의 단자와 배선을 점검한다"] },
      say: "버튼은 내장 풀업 저항을 사용하는 입력 모드로 설정합니다. 액티브 로우이므로 누르면 LOW입니다. 다음 실습에서는 버튼을 누를 때마다 LED의 출력을 반전합니다." },
  ],
};
