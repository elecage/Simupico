const HEAD = "from machine import Pin\nimport time\n\na = Pin(12, Pin.OUT)\nb = Pin(15, Pin.OUT)\n\n";
const LAST = "last_a = time.ticks_ms()\nlast_b = time.ticks_ms()\n\n";
const A = "    if time.ticks_diff(now, last_a) >= 300:\n        a.toggle()\n        last_a = time.ticks_add(last_a, 300)";
const B = A.replaceAll("last_a", "last_b").replaceAll("300", "500").replace("a.toggle", "b.toggle");
const LOOP = `while True:\n    now = time.ticks_ms()\n${A}\n${B}`;
const CODE = HEAD + LAST + LOOP;

export default {
  title: { small: "5장 · 실습 3", title: "주기가 다른 두 LED", lines: ["GP12의 LED는 0.3초마다, GP15의 LED는 0.5초마다 출력을 반전합니다."] },
  teaches: ["toggle", "ticks_ms", "ticks_diff", "ticks_add"],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 LED 두 개를 서로 다른 주기로 점멸합니다. 하나는 {0.3초|영점삼 초}마다, 다른 하나는 {0.5초|영점오 초}마다 출력을 반전합니다." },
    { full: null, say: "처음 화면에서 시작합니다.", do: (v) => v.fit() },

    { step: "부품", say: "LED와 저항을 두 쌍 배치합니다." },
    { say: "첫 번째 LED의 애노드는 15열에 꽂습니다.", do: async (v) => { await v.add("LED 5mm", "la"); await v.plug("la", "A", "a15"); } },
    { say: "같은 열에 330Ω 저항을 꽂습니다.", do: async (v) => { await v.add("저항", "ra"); await v.plug("ra", "1", "b15"); await v.set("ohms", "330"); } },
    { say: "두 번째 LED의 애노드는 36열입니다.", do: async (v) => { await v.add("LED 5mm", "lb"); await v.plug("lb", "A", "a36"); } },
    { say: "여기에도 330Ω 저항을 꽂습니다.", do: async (v) => { await v.add("저항", "rb"); await v.plug("rb", "1", "b36"); await v.set("ohms", "330"); } },

    { step: "배선", say: "GND부터 연결합니다." },
    { say: "검은색 점퍼선을 선택하고", do: async (v) => { await v.nothing(); await v.color("#212121"); } },
    { say: "피코의 GND와 LED의 캐소드를 {− 전원 줄|마이너스 전원 줄}에 연결합니다.", do: async (v) => { await v.wire("j61", "bn59"); await v.wire("e14", "bn14"); await v.wire("e35", "bn35"); } },
    { say: "첫 번째 LED의 저항은 주황색 점퍼선으로 GP12에 연결합니다.", do: async (v) => { await v.color("#fb8c00"); await v.wire("a19", "a48", [[0, -5], [29, -5]]); } },
    { say: "두 번째 LED의 저항은 노란색 점퍼선으로 GP15에 연결합니다.", do: async (v) => { await v.color("#fdd835"); await v.wire("a40", "a44", [[0, -6], [4, -6]]); } },

    { step: "코드", say: "먼저 앞에서 배운 sleep()으로 작성합니다." },
    { say: "기존 예제를 삭제하고", do: (v) => v.clearCode() },
    { say: "핀 두 개를 출력 모드로 설정합니다.", do: (v) => v.type(HEAD, 50) },
    { say: "{a의|에이의} 출력을 반전하고 {0.3초|영점삼 초} 지연합니다.", do: (v) => v.type("while True:\n    a.toggle()\n    time.sleep(0.3)\n", 80) },
    { card: { code: "led.toggle()", lines: ["출력을 반전한다. HIGH → LOW, LOW → HIGH"] },
      say: "toggle()은 핀의 출력을 반전합니다. HIGH이면 LOW로, LOW이면 HIGH로 변경합니다. 현재 상태를 확인하지 않아도 되어 점멸에 편리합니다." },
    { card: null, say: "{b의|비의} 출력을 반전하고 {0.5초|영점오 초} 지연합니다.", do: (v) => v.type("    b.toggle()\n    time.sleep(0.5)", 80) },

    { step: "실행", say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("la"); await v.lit("lb"); } },
    { say: "점멸은 하지만 두 LED의 주기가 같습니다.", do: (v) => v.wait(3200) },
    { say: "sleep()은 블로킹 함수입니다. 지연하는 동안 프로그램이 멈추므로 다른 작업을 처리하지 못합니다. {0.3초와 0.5초|영점삼 초와 영점오 초} 지연이 차례로 실행되어 둘 다 {0.8초|영점팔 초}마다 반전됩니다." },
    { say: "그래서 비차단 방식으로 변경합니다. 프로그램을 멈추지 않고 경과 시간을 계속 확인해, 주기가 지난 LED만 반전하는 방식입니다." },

    { step: "코드", say: "while부터 아래를 모두 삭제합니다.", do: async (v) => {
      const r = await v.textAt("while True:");
      await v.clickAt(r.x + 2, r.y + r.height / 2);
      await v.page.keyboard.press("Home");
      await v.page.keyboard.press("Control+Shift+End");
      await v.wait(600);
      await v.page.keyboard.press("Delete");
    } },
    { say: "LED마다 마지막으로 반전한 시각을 저장할 변수를 선언합니다.", do: (v) => v.type(LAST, 70) },
    { card: { code: "time.ticks_ms()", lines: ["부팅한 뒤 경과한 시간을 ms 단위로 반환한다", "1000 ms = 1초"] },
      say: "ticks_ms()는 밀리초 단위로 증가하는 카운터의 값을 반환합니다. 1초는 {1000밀리초|천 밀리초}입니다. 값 하나로는 의미가 없고, 두 값의 차이로 경과 시간을 구합니다." },
    { card: null, say: "루프를 반복할 때마다 카운터의 현재 값을 읽습니다.", do: (v) => v.type("while True:\n    now = time.ticks_ms()\n", 70) },
    { say: "마지막으로 반전한 뒤 {300밀리초|삼백 밀리초}가 경과했는지 확인합니다.", do: (v) => v.type("    if time.ticks_diff(now, last_a) >= 300:\n", 70) },
    { card: { code: "time.ticks_diff(나중, 먼저)", lines: ["경과 시간을 ms 단위로 반환한다", "time.ticks_add(시각, ms)  시각에 시간을 더한다"] },
      say: "ticks_diff()는 두 시각의 차이, 즉 경과 시간을 반환합니다. 첫 번째 인자가 나중 시각입니다. 뺄셈 연산자를 사용하지 않는 이유는 오버플로 때문입니다. ticks_ms()의 값은 약 {12일|십이 일}마다 {0으로|영으로} 돌아가지만, 이 함수는 그때도 경과 시간을 정확하게 계산합니다. ticks_add()는 시각에 시간을 더합니다." },
    { card: null, say: "주기가 지났으면 LED의 출력을 반전하고 마지막 시각에 {300을|삼백을} 더합니다.", do: (v) => v.type("        a.toggle()\n        last_a = time.ticks_add(last_a, 300)\n", 70) },
    { say: "{b도|비도} 같은 방법으로 {500밀리초|오백 밀리초}마다 반전합니다.", do: (v) => v.type(B, 60) },
    { say: "이제 코드에 블로킹 함수가 없습니다. 루프가 멈추지 않고 실행되면서 두 LED의 경과 시간을 각각 확인합니다." },

    { step: "실행", say: "실행합니다.", do: async (v) => { if ((await v.code()) !== CODE) throw new Error(await v.code()); await v.run(); await v.lit("la"); await v.lit("lb"); } },
    { say: "이제 두 LED가 서로 다른 주기로 점멸합니다.", do: (v) => v.wait(4000) },

    { step: "디버깅", say: "이번에는 ticks_diff()의 인자 순서가 바뀐 경우입니다." },
    { say: "두 인자의 순서를 서로 바꾸고", do: (v) => v.replace("(now, last_a)", "(last_a, now)") },
    { say: "실행합니다.", do: async (v) => { await v.run(); await v.lit("lb"); await v.lit("la", false); } },
    { say: "첫 번째 LED만 켜지지 않습니다.", do: (v) => v.ring(v.part("la"), 3000) },
    { say: "예외는 발생하지 않습니다. 이럴 때는 프로그램을 중지하고 REPL에서 변수의 값을 확인합니다." },
    { say: "Ctrl+C를 누르면", do: async (v) => { await v.click(v.button("Ctrl+C")); await v.status("프로그램 끝"); } },
    { say: "프로그램은 중지되지만 전역 변수의 값은 유지됩니다. 그래서 코드의 수식을 REPL에서 그대로 실행해 볼 수 있습니다." },
    { say: "조건식에 사용한 수식을 입력합니다.", do: async (v) => { await v.console("time.ticks_diff(last_a, now)"); await v.printed(/\n-\d+/); } },
    { say: "음수가 반환됩니다.", do: (v) => v.ring(".side-console", 2600) },
    { say: "이전 시각에서 현재 시각을 뺐기 때문입니다. 경과 시간이 음수이므로 조건식이 항상 거짓이 되고 toggle()이 호출되지 않습니다." },
    { say: "인자의 순서를 원래대로 수정하고", do: (v) => v.replace("(last_a, now)", "(now, last_a)") },
    { say: "실행하면 두 LED가 모두 점멸합니다.", do: async (v) => { await v.run(); await v.lit("la"); await v.lit("lb"); } },

    { step: "확인", say: "실습을 열어 채점합니다." },
    { say: "열기를 누르고 5장의 실습 3을 선택합니다.", do: (v) => v.openBook("디지털 출력", /실습 3\s*주기가 다른/) },
    { say: "작성한 코드를 입력하고", do: (v) => v.paste(`${CODE}\n`) },
    { say: "확인하기를 누릅니다.", do: (v) => v.check() },
    { say: "두 LED의 반전 주기가 모두 조건을 만족합니다.", do: (v) => v.ring(v.page.getByTestId("results"), 2600) },
    { step: null, full: { small: "정리", title: "주기가 다른 두 LED", lines: ["sleep()은 블로킹 함수이므로 실행 중에 다른 작업을 처리하지 못한다", "비차단 방식은 ticks_ms()와 ticks_diff()로 경과 시간을 확인한다", "Ctrl+C로 중지하고 REPL에서 변수의 값을 확인한다"] },
      say: "sleep()은 프로그램 전체를 멈추는 블로킹 함수입니다. 여러 작업을 동시에 처리하려면 경과 시간을 확인하는 비차단 방식으로 작성합니다. 다음 장에서는 디지털 입력으로 버튼을 읽습니다." },
  ],
};
