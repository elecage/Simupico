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
  title: { small: "5장 · 실습 2", title: "왔다 갔다 하는 불빛", lines: ["LED 네 개를 차례로 켜서 불빛이 왕복하게 합니다."] },
  teaches: [],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 LED 네 개를 하나씩 차례로 켭니다. 불빛이 끝까지 갔다가 되돌아오게 만듭니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항이 네 개씩 필요합니다. 한 쌍씩 배치하겠습니다." },
    { say: "첫 번째 LED는 긴 다리를 15번에 꽂고 같은 줄에 330Ω 저항을 꽂습니다.", do: (v) => pair(v, 12, 15) },
    { say: "두 번째 LED는 22번입니다.", do: (v) => pair(v, 13, 22) },
    { say: "세 번째는 29번입니다.", do: (v) => pair(v, 14, 29) },
    { say: "네 번째는 36번입니다.", do: (v) => pair(v, 15, 36) },
    { say: "일곱 칸씩 간격을 두었습니다. 저항의 다리가 옆 LED의 줄에 닿으면 안 되기 때문입니다." },

    { step: "배선", say: "먼저 GND부터 연결합니다." },
    { say: "검은 전선을 선택하고", do: async (v) => { await v.nothing(); await v.color("#212121"); } },
    { say: "피코의 GND를 파란 줄에 연결합니다.", do: (v) => v.wire("j61", "bn59") },
    { say: "LED의 짧은 다리도 하나씩 파란 줄에 연결합니다.", do: async (v) => { for (const c of [14, 21, 28, 35]) await v.wire(`e${c}`, `bn${c}`); } },
    { say: "이렇게 하면 LED 네 개가 피코의 GND 핀 하나를 함께 사용합니다." },
    { say: "신호선은 구분하기 쉽게 색을 다르게 합니다." },
    { say: "주황색은 첫 번째 LED와 GP12", do: async (v) => { await v.color("#fb8c00"); await v.wire("a19", "a48", [[0, -5], [29, -5]]); } },
    { say: "파란색은 두 번째 LED와 GP13", do: async (v) => { await v.color("#1e88e5"); await v.wire("a26", "a47", [[0, -6], [21, -6]]); } },
    { say: "초록색은 세 번째 LED와 GP14", do: async (v) => { await v.color("#43a047"); await v.wire("a33", "a45", [[0, -7], [12, -7]]); } },
    { say: "노란색은 네 번째 LED와 GP15에 연결합니다.", do: async (v) => { await v.color("#fdd835"); await v.wire("a40", "a44", [[0, -8], [4, -8]]); } },
    { say: "GP13과 GP14 사이는 한 칸 떨어져 있습니다.", do: async (v) => { await v.point("a47"); await v.point("a46"); await v.point("a45"); } },
    { say: "그 사이에 GND 핀이 있으니 잘못 꽂지 않도록 주의하세요." },

    { step: "코드", say: "이제 코드를 작성합니다." },
    { say: "들어 있던 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "Pin과 time을 가져옵니다.", do: (v) => v.type("from machine import Pin\nimport time\n\n", 60) },
    { say: "핀 네 개를 리스트 하나에 저장합니다.", do: (v) => v.type("leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\n\n", 80) },
    { card: { code: "[Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]", lines: ["n에 12, 13, 14, 15를 차례로 대입해 Pin을 만든다", "leds[0]  GP12의 LED", "leds[3]  GP15의 LED"] },
      say: "대괄호 안의 for는 12부터 15까지 차례로 핀 객체를 만들어 리스트에 저장합니다. 같은 줄을 네 번 작성하지 않아도 됩니다. 꺼낼 때는 대괄호 안에 번호를 입력합니다. 번호는 1이 아니라 {0|영}부터 시작합니다." },
    { card: null, say: "계속 반복하면서", do: (v) => v.type("while True:\n", 80) },
    { say: "{0번|영 번}부터 {3번|삼 번}까지 차례로 꺼냅니다.", do: (v) => v.type("    for i in (0, 1, 2, 3):\n", 80) },
    { say: "켜고 잠깐 기다렸다가 끕니다.", do: (v) => v.type("        leds[i].on()\n        time.sleep(0.15)\n        leds[i].off()", 80) },

    { step: "실행", say: "실행하면 불빛이 오른쪽으로 이동합니다.", do: async (v) => { await v.run(); await v.lit("l12"); await v.lit("l15"); } },
    { say: "그런데 끝에 닿으면 처음 위치에서 다시 시작합니다.", do: async (v) => { await v.lit("l15"); await v.lit("l12"); await v.wait(1500); } },
    { say: "되돌아오려면 돌아오는 순서도 추가해야 합니다." },
    { say: "{3 다음에 2와 1을|삼 다음에 이와 일을} 추가합니다.", do: (v) => v.replace("(0, 1, 2, 3)", "(0, 1, 2, 3, 2, 1)") },
    { say: "다시 실행하니 불빛이 왕복합니다.", do: async (v) => { await v.run(); await v.lit("l15"); await v.lit("l13"); await v.wait(1500); } },
    { say: "마지막에 {0을 추가하지 않은|영을 넣지 않은} 이유가 있습니다. 반복이 처음으로 돌아가면 바로 {0번이|영 번이} 켜집니다. {0을|영을} 또 추가하면 왼쪽 끝 LED만 두 배로 오래 켜집니다." },

    { step: "디버깅", say: "리스트를 사용할 때 흔히 하는 실수를 해 보겠습니다. 번호가 1부터 시작한다고 생각하는 실수입니다." },
    { say: "순서를 {1, 2, 3, 4|일 이 삼 사}로 변경하고", do: (v) => v.replace("(0, 1, 2, 3, 2, 1)", "(1, 2, 3, 4, 3, 2)") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.printed("IndexError"); } },
    { say: "세 개가 켜진 다음 IndexError가 발생했습니다.", do: (v) => v.ring(".side-console", 2800) },
    { say: "리스트에 없는 번호를 꺼내려 했다는 뜻입니다. LED가 네 개면 번호는 {0부터 3까지|영부터 삼까지}입니다. 4번은 없습니다." },
    { say: "순서를 원래대로 수정합니다.", do: (v) => v.replace("(1, 2, 3, 4, 3, 2)", "(0, 1, 2, 3, 2, 1)") },
    { say: "이번에는 끄는 줄을 삭제합니다.", do: (v) => v.replace("        leds[i].off()", "") },
    { say: "실행하면 LED가 하나씩 늘어나 모두 켜집니다.", do: async (v) => { await v.run(); for (const n of [12, 13, 14, 15]) await v.lit(`l${n}`); await v.wait(1200); } },
    { say: "오류는 없습니다. 켠 핀은 끌 때까지 켜져 있으니 켜는 줄이 있으면 끄는 줄도 있는지 확인하세요." },
    { say: "끄는 줄을 다시 입력하고", do: async (v) => {
      const r = await v.textAt("time.sleep(0.15)");
      await v.clickAt(r.x + r.width, r.y + r.height / 2);
      await v.page.keyboard.press("ControlOrMeta+End");
      await v.type("        leds[i].off()", 80);
    } },
    { say: "실행하면 불빛이 다시 왕복합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.lit("l15"); await v.lit("l12"); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 5장의 실습 2를 선택합니다.", do: (v) => v.openBook("디지털 출력", /실습 2\s*왔다 갔다/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "세 항목 모두 통과했습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2400) },
    { step: null, full: { small: "정리", title: "왔다 갔다 하는 불빛", lines: ["핀을 리스트에 저장하면 번호로 꺼낼 수 있다", "번호는 0부터 시작한다", "켜는 순서만 변경하면 불빛의 움직임이 달라진다"] },
      say: "핀을 리스트에 저장하면 번호로 꺼내 사용할 수 있습니다. 번호는 {0부터|영부터} 시작합니다. 순서를 변경해서 새로운 움직임도 만들어 보세요." },
  ],
};
