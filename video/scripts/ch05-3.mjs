const HEAD = "from machine import Pin\nimport time\n\na = Pin(12, Pin.OUT)\nb = Pin(15, Pin.OUT)\n\n";
const LAST = "last_a = time.ticks_ms()\nlast_b = time.ticks_ms()\n\n";
const A = "    if time.ticks_diff(now, last_a) >= 300:\n        a.toggle()\n        last_a = time.ticks_add(last_a, 300)";
const B = A.replaceAll("last_a", "last_b").replaceAll("300", "500").replace("a.toggle", "b.toggle");
const LOOP = `while True:\n    now = time.ticks_ms()\n${A}\n${B}`;
const CODE = HEAD + LAST + LOOP;

export default {
  title: { small: "5장 · 실습 3", title: "박자가 다른 두 LED", lines: ["GP12의 LED는 0.3초마다, GP15의 LED는 0.5초마다 바뀝니다."] },
  teaches: ["toggle", "ticks_ms", "ticks_diff", "ticks_add"],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 LED 두 개를 서로 다른 박자로 깜빡입니다. 하나는 {0.3초|영점삼 초}마다, 다른 하나는 {0.5초|영점오 초}마다 상태가 바뀝니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항을 두 쌍 배치합니다." },
    { say: "첫 번째 LED의 긴 다리는 15번에 꽂습니다.", do: async (v) => { await v.add("LED 5mm", "la"); await v.plug("la", "A", "a15"); } },
    { say: "같은 줄에 330Ω 저항을 꽂습니다.", do: async (v) => { await v.add("저항", "ra"); await v.plug("ra", "1", "b15"); await v.set("ohms", "330"); } },
    { say: "두 번째 LED는 36번입니다.", do: async (v) => { await v.add("LED 5mm", "lb"); await v.plug("lb", "A", "a36"); } },
    { say: "여기에도 330Ω 저항을 꽂습니다.", do: async (v) => { await v.add("저항", "rb"); await v.plug("rb", "1", "b36"); await v.set("ohms", "330"); } },

    { step: "배선", say: "GND부터 연결합니다." },
    { say: "검은 전선을 선택하고", do: async (v) => { await v.nothing(); await v.color("#212121"); } },
    { say: "피코의 GND와 LED의 짧은 다리를 파란 줄에 연결합니다.", do: async (v) => { await v.wire("j61", "bn59"); await v.wire("e14", "bn14"); await v.wire("e35", "bn35"); } },
    { say: "첫 번째 LED의 저항은 주황색 전선으로 GP12에 연결합니다.", do: async (v) => { await v.color("#fb8c00"); await v.wire("a19", "a48", [[0, -5], [29, -5]]); } },
    { say: "두 번째 LED의 저항은 노란색 전선으로 GP15에 연결합니다.", do: async (v) => { await v.color("#fdd835"); await v.wire("a40", "a44", [[0, -6], [4, -6]]); } },

    { step: "코드", say: "먼저 앞에서 배운 sleep()으로 해 보겠습니다." },
    { say: "예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "핀 두 개를 준비합니다.", do: (v) => v.type(HEAD, 50) },
    { say: "{a의|에이의} 상태를 변경하고 {0.3초|영점삼 초} 기다립니다.", do: (v) => v.type("while True:\n    a.toggle()\n    time.sleep(0.3)\n", 80) },
    { card: { code: "led.toggle()", lines: ["켜져 있으면 끄고, 꺼져 있으면 켠다"] },
      say: "toggle()은 핀의 상태를 반전합니다. 켜져 있으면 끄고 꺼져 있으면 켭니다. 현재 상태를 몰라도 되니 깜빡일 때 편리합니다." },
    { card: null, say: "{b의|비의} 상태를 변경하고 {0.5초|영점오 초} 기다립니다.", do: (v) => v.type("    b.toggle()\n    time.sleep(0.5)", 80) },

    { step: "실행", say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("la"); await v.lit("lb"); } },
    { say: "깜빡이기는 하지만 두 LED의 박자가 같습니다.", do: (v) => v.wait(3200) },
    { say: "sleep()으로 기다리는 동안에는 다른 일을 할 수 없기 때문입니다. {0.3초와 0.5초를|영점삼 초와 영점오 초를} 차례로 기다리니 둘 다 {0.8초|영점팔 초}마다 바뀝니다." },
    { say: "기다리는 대신 시각을 확인하면 됩니다. 현재 시각을 계속 확인하다가 시간이 된 LED만 상태를 변경하는 방법입니다." },

    { step: "코드", say: "while부터 아래를 모두 삭제합니다.", do: async (v) => {
      const r = await v.textAt("while True:");
      await v.clickAt(r.x + 2, r.y + r.height / 2);
      await v.page.keyboard.press("Home");
      await v.page.keyboard.press("Control+Shift+End");
      await v.wait(600);
      await v.page.keyboard.press("Delete");
    } },
    { say: "LED마다 마지막으로 변경한 시각을 저장할 변수를 만듭니다.", do: (v) => v.type(LAST, 70) },
    { card: { code: "time.ticks_ms()", lines: ["현재 시각을 밀리초로 알려 준다", "1000밀리초 = 1초"] },
      say: "ticks_ms()는 현재 시각을 밀리초로 알려 줍니다. 1초는 {1000밀리초|천 밀리초}입니다. 몇 시 몇 분인지가 아니라 계속 증가하는 숫자입니다. 두 시각의 차이를 구하는 데 사용합니다." },
    { card: null, say: "반복할 때마다 현재 시각을 읽습니다.", do: (v) => v.type("while True:\n    now = time.ticks_ms()\n", 70) },
    { say: "마지막으로 변경한 뒤 {300밀리초|삼백 밀리초}가 지났는지 확인합니다.", do: (v) => v.type("    if time.ticks_diff(now, last_a) >= 300:\n", 70) },
    { card: { code: "time.ticks_diff(나중, 먼저)", lines: ["두 시각의 차이를 밀리초로 구한다", "time.ticks_add(시각, 밀리초)  시각에 시간을 더한다"] },
      say: "ticks_diff()는 두 시각의 차이를 구합니다. 나중 시각을 앞에 입력합니다. 빼기를 사용하지 않는 이유가 있습니다. ticks_ms()의 숫자는 약 {12일|십이 일}마다 {0으로|영으로} 돌아가는데 이 함수는 그때도 차이를 올바르게 구합니다. ticks_add()는 시각에 시간을 더합니다." },
    { card: null, say: "시간이 됐으면 LED의 상태를 변경하고 마지막 시각에 {300을|삼백을} 더합니다.", do: (v) => v.type("        a.toggle()\n        last_a = time.ticks_add(last_a, 300)\n", 70) },
    { say: "{b도|비도} 같은 방법으로 {500밀리초|오백 밀리초}마다 변경합니다.", do: (v) => v.type(B, 60) },
    { say: "어디에도 sleep()이 없습니다. 반복문은 기다리지 않고 계속 실행되면서 두 LED의 시간을 번갈아 확인합니다." },

    { step: "실행", say: "실행합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.lit("la"); await v.lit("lb"); } },
    { say: "이제 두 LED가 서로 다른 박자로 깜빡입니다.", do: (v) => v.wait(4000) },

    { step: "디버깅", say: "ticks_diff()의 순서를 바꿔 입력하면 어떻게 될까요?" },
    { say: "두 값의 위치를 서로 바꾸고", do: (v) => v.replace("(now, last_a)", "(last_a, now)") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("lb"); await v.lit("la", false); } },
    { say: "첫 번째 LED만 켜지지 않습니다.", do: (v) => v.ring(v.part("la"), 3000) },
    { say: "오류도 없습니다. 이럴 때는 프로그램을 중지하고 값을 직접 확인합니다." },
    { say: "Ctrl+C를 누르면", do: async (v) => { await v.click(v.button("Ctrl+C")); await v.status("프로그램 끝"); } },
    { say: "프로그램은 중지되지만 변수의 값은 그대로 있습니다. 그래서 코드에 있는 계산을 콘솔에서 다시 실행해 볼 수 있습니다." },
    { say: "의심스러운 부분을 그대로 입력합니다.", do: async (v) => { await v.console("time.ticks_diff(last_a, now)"); await v.printed(/\n-\d+/); } },
    { say: "음수가 출력됐습니다.", do: (v) => v.ring(".side-console", 2600) },
    { say: "먼저 시각에서 나중 시각을 뺐기 때문입니다. 음수는 {300보다|삼백보다} 커질 수 없으니 LED의 상태를 변경하는 줄이 실행되지 않았습니다." },
    { say: "순서를 원래대로 수정하고", do: (v) => v.replace("(last_a, now)", "(now, last_a)") },
    { say: "실행하면 두 LED가 모두 깜빡입니다.", do: async (v) => { await v.run(); await v.lit("la"); await v.lit("lb"); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 5장의 실습 3을 선택합니다.", do: (v) => v.openBook("디지털 출력", /실습 3\s*박자가 다른/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "두 LED 모두 정한 시간마다 바뀌었습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "박자가 다른 두 LED", lines: ["sleep()으로 기다리는 동안에는 다른 일을 하지 못한다", "ticks_ms()로 시각을 읽고 ticks_diff()로 차이를 구한다", "값이 의심스러우면 Ctrl+C로 중지하고 콘솔에서 확인한다"] },
      say: "sleep()으로 기다리는 동안에는 다른 일을 하지 못합니다. 여러 일을 함께 하려면 ticks_ms()로 시각을 확인하세요. 다음 장에서는 버튼으로 입력을 받습니다." },
  ],
};
