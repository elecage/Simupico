const HEAD = "from machine import Pin\nimport time\n\nleds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\n\n";
const CODE = `${HEAD}while True:\n    for i in (0, 1, 2, 3, 2, 1):\n        leds[i].on()\n        time.sleep(0.15)\n        leds[i].off()`;

/** A LED and its resistor: the long leg in column `at`. */
const pair = async (v, n, at) => {
  await v.add("LED 5mm", `l${n}`);
  await v.plug(`l${n}`, "A", `a${at}`);
  await v.add("저항", `r${n}`);
  await v.plug(`r${n}`, "1", `b${at}`);
  await v.set("ohms", "330");
};

export default {
  title: { small: "5장 · 실습 2", title: "LED 왕복 점등", lines: ["LED 네 개를 리스트로 제어해 왕복하면서 점등합니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 LED 네 개를 왕복하면서 하나씩 점등합니다. GPIO 핀 네 개를 리스트로 제어합니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항이 네 개씩 필요합니다. 한 쌍씩 배치하겠습니다." },
    { say: "첫 번째 LED는 애노드를 15열에 꽂고 같은 열에 330Ω 저항을 꽂습니다.", do: (v) => pair(v, 12, 15) },
    { say: "두 번째 LED의 애노드는 22열입니다.", do: (v) => pair(v, 13, 22) },
    { say: "세 번째는 29열입니다.", do: (v) => pair(v, 14, 29) },
    { say: "네 번째는 36열입니다.", do: (v) => pair(v, 15, 36) },
    { say: "일곱 열씩 간격을 두었습니다. 저항과 옆 LED가 같은 열에 꽂히면 의도하지 않게 연결되기 때문입니다." },

    { step: "배선", say: "먼저 GND부터 연결합니다." },
    { say: "검은색 점퍼선을 선택하고", do: async (v) => { await v.nothing(); await v.color("#212121"); } },
    { say: "피코의 GND를 {− 전원 줄|마이너스 전원 줄}에 연결합니다.", do: (v) => v.wire("j61", "bn59") },
    { say: "LED 네 개의 캐소드도 GND 전원 줄에 연결합니다.", do: async (v) => { for (const c of [14, 21, 28, 35]) await v.wire(`e${c}`, `bn${c}`); } },
    { say: "이렇게 하면 LED 네 개가 GND를 공유합니다." },
    { say: "신호선은 색으로 구분합니다." },
    { say: "주황색은 첫 번째 LED와 GP12", do: async (v) => { await v.color("#fb8c00"); await v.wire("a19", "a48", [[0, -5], [29, -5]]); } },
    { say: "파란색은 두 번째 LED와 GP13", do: async (v) => { await v.color("#1e88e5"); await v.wire("a26", "a47", [[0, -6], [21, -6]]); } },
    { say: "초록색은 세 번째 LED와 GP14", do: async (v) => { await v.color("#43a047"); await v.wire("a33", "a45", [[0, -7], [12, -7]]); } },
    { say: "노란색은 네 번째 LED와 GP15에 연결합니다.", do: async (v) => { await v.color("#fdd835"); await v.wire("a40", "a44", [[0, -8], [4, -8]]); } },
    { say: "GP13과 GP14 사이에는 GND 핀이 있습니다.", do: async (v) => { await v.point("a47"); await v.point("a46"); await v.point("a45"); } },
    { say: "그래서 핀 간격이 한 칸 더 넓습니다. 신호선을 GND에 연결하지 않도록 주의하세요." },

    { step: "코드", say: "이제 코드를 작성합니다." },
    { say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "Pin 클래스와 time 모듈을 임포트합니다.", do: (v) => v.type("from machine import Pin\nimport time\n\n", 60) },
    { say: "Pin 객체 네 개를 리스트에 저장합니다.", do: (v) => v.type("leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\n\n", 80) },
    { card: { code: "[Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]", lines: ["리스트 컴프리헨션: 12~15의 Pin 객체를 생성한다", "leds[0]  첫 번째 요소, GP12", "leds[3]  마지막 요소, GP15"] },
      say: "이 문법을 리스트 컴프리헨션이라고 합니다. GP12부터 GP15까지 Pin 객체 네 개를 생성해 리스트에 저장합니다. 각 요소에는 대괄호와 인덱스로 접근합니다. 인덱스는 {0|영}부터 시작합니다." },
    { card: null, say: "무한 루프 안에서", do: (v) => v.type("while True:\n", 80) },
    { say: "인덱스를 {0|영}부터 {3|삼}까지 차례로 변경합니다.", do: (v) => v.type("    for i in (0, 1, 2, 3):\n", 80) },
    { say: "해당 LED를 켜고 {0.15초|영점일오 초} 뒤에 끕니다.", do: (v) => v.type("        leds[i].on()\n        time.sleep(0.15)\n        leds[i].off()", 80) },

    { step: "실행", say: "실행하면 LED가 왼쪽부터 차례로 점등됩니다.", do: async (v) => { await v.run(); await v.lit("l12"); await v.lit("l15"); } },
    { say: "그런데 마지막 LED 다음에는 다시 첫 번째 LED가 켜집니다.", do: async (v) => { await v.lit("l15"); await v.lit("l12"); await v.wait(1500); } },
    { say: "왕복하려면 역순의 인덱스도 추가해야 합니다." },
    { say: "{3 다음에 인덱스 2와 1을|삼 다음에 인덱스 이와 일을} 추가합니다.", do: (v) => v.replace("(0, 1, 2, 3)", "(0, 1, 2, 3, 2, 1)") },
    { say: "다시 실행하면 LED가 왕복하면서 점등됩니다.", do: async (v) => { await v.run(); await v.lit("l15"); await v.lit("l13"); await v.wait(1500); } },
    { say: "마지막에 {0을|영을} 추가하지 않은 이유가 있습니다. 다음 주기가 인덱스 {0부터|영부터} 시작하기 때문입니다. {0을|영을} 추가하면 첫 번째 LED의 점등 시간만 두 배가 됩니다." },

    { step: "디버깅", say: "이번에는 인덱스 오류를 디버깅합니다. 인덱스를 1부터 시작한 경우입니다." },
    { say: "인덱스를 {1, 2, 3, 4|일 이 삼 사}로 변경하고", do: (v) => v.replace("(0, 1, 2, 3, 2, 1)", "(1, 2, 3, 4, 3, 2)") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.printed("IndexError"); } },
    { say: "LED 세 개가 켜진 다음 IndexError가 발생합니다.", do: (v) => v.ring(".side-console", 2800) },
    { say: "IndexError는 리스트의 범위를 벗어난 인덱스에 접근했을 때 발생합니다. 요소가 네 개이면 유효한 인덱스는 {0부터 3까지|영부터 삼까지}입니다." },
    { say: "인덱스를 원래대로 수정합니다.", do: (v) => v.replace("(1, 2, 3, 4, 3, 2)", "(0, 1, 2, 3, 2, 1)") },
    { say: "이번에는 off()를 호출하는 줄을 삭제합니다.", do: (v) => v.replace("        leds[i].off()", "") },
    { say: "실행하면 LED가 차례로 켜진 뒤 모두 켜진 상태로 유지됩니다.", do: async (v) => { await v.run(); for (const n of [12, 13, 14, 15]) await v.lit(`l${n}`); await v.wait(1200); } },
    { say: "예외는 발생하지 않습니다. GPIO는 LOW를 출력할 때까지 HIGH를 유지합니다. on()과 off()가 짝을 이루는지 확인하세요." },
    { say: "off()를 다시 입력하고", do: async (v) => {
      const r = await v.textAt("time.sleep(0.15)");
      await v.clickAt(r.x + r.width, r.y + r.height / 2);
      await v.page.keyboard.press("ControlOrMeta+End");
      await v.type("        leds[i].off()", 80);
    } },
    { say: "실행하면 LED가 정상적으로 왕복합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.lit("l15"); await v.lit("l12"); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 5장의 실습 2를 선택합니다.", do: (v) => v.openBook("디지털 출력", /실습 2\s*LED 왕복/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "세 항목 모두 통과했습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2400) },
    { step: null, full: { small: "정리", title: "LED 왕복 점등", lines: ["Pin 객체를 리스트에 저장하고 인덱스로 접근한다", "인덱스는 0부터 시작한다", "인덱스의 순서로 점등 순서를 정한다"] },
      say: "Pin 객체를 리스트에 저장하면 인덱스로 접근할 수 있습니다. 인덱스는 {0부터|영부터} 시작합니다. 인덱스의 순서를 변경해 다른 점등 패턴도 만들어 보세요." },
  ],
};
