const CODE = "from machine import Pin\n\nled = Pin(15, Pin.OUT)\nled.on()";

export default {
  title: { small: "4장 · 실습 1", title: "LED 켜기", lines: ["GP15에 연결한 LED를 켜고, 프로그램이 끝난 뒤에도 켜진 채로 둡니다."] },
  /** Names explained here for the first time. */
  teaches: ["machine", "Pin", "OUT", "on", "off"],
  code: CODE,
  steps: [
    { say: "이번 실습에서는 피코로 LED 하나를 켭니다. 부품을 놓고 배선한 다음 코드를 쓰고, 잘못됐을 때 고치는 방법까지 해 보겠습니다." },
    { full: null, say: "시뮬레이터를 처음 열면 브레드보드에 피코만 꽂혀 있습니다. 왼쪽에는 부품, 오른쪽에는 코드, 아래에는 시리얼 콘솔이 있습니다.",
      do: async (v) => { await v.ring(".library", 2600); await v.ring(".side-code", 1600); await v.ring(".side-console", 1800); }, after: 4600 },

    { step: "부품", say: "먼저 부품을 놓습니다. 왼쪽 목록에서 LED를 누릅니다.", do: (v) => v.add("LED 5mm", "led"), after: 2200 },
    { say: "LED에는 방향이 있습니다. 긴 다리가 플러스, 짧은 다리가 마이너스입니다. 전류는 긴 다리로 들어가 짧은 다리로 나옵니다.", do: async (v) => { await v.ring(v.part("led"), 6500); } },
    { say: "LED를 끌어서 브레드보드 위쪽 30번과 31번 구멍에 꽂습니다. 긴 다리가 31번에 들어가야 합니다.", do: async (v) => { await v.fit(); await v.plug("led", "A", "a31"); } },
    { say: "다음은 저항입니다. 저항이 없으면 전류가 너무 많이 흘러 LED나 핀이 망가질 수 있습니다.", do: (v) => v.add("저항", "r"), after: 600 },
    { say: "저항도 끌어서 옮깁니다. LED의 긴 다리와 이어지도록 한쪽 다리를 31번 줄에 꽂습니다.", do: async (v) => { await v.plug("r", "1", "b31"); } },
    { say: "저항값은 오른쪽 속성 창에서 바꿉니다. 교재와 같은 330Ω으로 맞춥니다.", do: async (v) => {
      await v.click(v.page.getByLabel("ohms")); await v.page.keyboard.press("ControlOrMeta+a"); await v.page.keyboard.type("330", { delay: 160 }); await v.page.keyboard.press("Enter"); } },

    { step: "배선", say: "이제 전선을 잇습니다. 빈 곳을 눌러 선택을 풀고 마우스 휠로 배선할 곳을 확대합니다.", do: async (v) => { await v.nothing(); await v.look("tn29", "bn29", "a46"); } },
    { say: "구멍에 마우스를 올리면 속으로 이어진 구멍이 함께 표시됩니다. 세로로 다섯 개씩 이어져 있습니다. 그래서 LED의 긴 다리와 저항은 벌써 연결됐습니다.", do: async (v) => { await v.point("d31"); await v.wait(3500); await v.point("e31"); } },
    { say: "검은 전선부터 놓습니다. 피코의 38번 핀은 GND입니다. 전류가 돌아가는 자리이고 전압은 0V입니다. 이 줄의 빈 구멍을 누르고 아래쪽 파란 줄을 누르면 전선이 놓입니다.", do: async (v) => { await v.color("#212121"); await v.fit(); await v.look("i55", "bp59", "j62"); await v.wire("j61", "bn59"); } },
    { say: "이제 파란 줄 전체가 GND입니다. LED의 짧은 다리가 있는 30번 줄도 파란 줄에 잇습니다.", do: async (v) => { await v.fit(); await v.look("tn29", "bn29", "a46"); await v.wire("e30", "bn29"); }, after: 500 },
    { say: "남은 저항 다리는 GP15에 잇습니다. 주황색을 고르고 저항이 있는 35번 줄에서 시작합니다. 빈 곳을 누르면 전선이 그 자리에서 꺾입니다.", do: async (v) => { await v.color("#fb8c00"); await v.wait(1500); await v.wire("a35", "a44", [[0, -5], [9, -5]]); }, after: 600 },
    { say: "전류가 흐르는 길을 따라가 볼까요? GP15에서 나와 저항과 LED를 지나 GND로 돌아옵니다. 이 길이 한 군데라도 끊기면 LED는 켜지지 않습니다.", do: async (v) => {
      await v.fit();
      for (const p of ["a44", "a35", "r.2", "r.1", "led.A", "led.K", "e30", "bn29", "bn59", "j61"]) await v.point(p); }, after: 600 },

    { step: "코드", say: "이제 코드를 쓸 차례입니다. 들어 있던 예제는 지우고 새로 씁니다.", do: async (v) => { await v.fit(); await v.clearCode(); } },
    { say: "먼저 핀을 다루는 데 필요한 것을 가져옵니다.", do: (v) => v.type("from machine import Pin\n\n", 80) },
    { card: { title: "처음 나온 것", code: "from machine import Pin", lines: ["machine  피코의 핀과 하드웨어를 다루는 모듈", "Pin  핀 하나를 켜고 끄고 읽는 클래스", "from A import B  모듈 A에서 B만 가져온다"] },
      say: "모듈은 관련 있는 기능을 모아 둔 묶음입니다. machine 모듈에는 피코의 하드웨어를 다루는 기능이 들어 있습니다. 여기서 Pin 클래스를 가져왔습니다. 클래스는 객체를 찍어 내는 틀이고, Pin으로는 핀 하나를 다루는 객체를 만듭니다." },
    { card: null, say: "{15번|십오번} 핀을 다루는 객체를 만들어 {led|엘이디}라는 이름을 붙입니다.", do: (v) => v.type("led = Pin(15, Pin.OUT)\n", 80) },
    { card: { title: "처음 나온 것", code: "Pin(번호, 방향)", lines: ["번호  GP 뒤에 붙은 숫자", "Pin.OUT  출력. 피코가 전압을 내보낸다"] },
      say: "괄호 안의 첫째 값은 핀 번호입니다. 보드 가장자리에서 센 순서가 아니라 {GP|지피} 뒤에 붙은 숫자입니다. 둘째 값 Pin.OUT은 이 핀으로 전압을 내보낸다는 뜻입니다.", },
    { card: null, say: "이제 핀을 켭니다.", do: (v) => v.type("led.on()", 90) },
    { card: { title: "처음 나온 것", code: "led.on()    led.off()", lines: ["on()  핀을 3.3 V로 만든다", "off()  핀을 0 V로 만든다"] },
      say: "on()을 부르면 핀에서 {3.3 V|삼점삼 볼트}가 나옵니다. 그러면 전류가 흘러 LED가 켜집니다. 끌 때는 off()를 씁니다." },

    { card: null, step: "실행", say: "실행을 누르면 LED가 켜집니다.", do: async (v) => { await v.run(); await v.lit("led"); await v.ring(v.part("led"), 1800); }, after: 200 },
    { say: "그런데 위쪽에는 프로그램 끝이라고 나옵니다. 프로그램이 끝나도 핀은 마지막 상태 그대로라서 LED가 계속 켜져 있습니다.", do: async (v) => { await v.status("프로그램 끝"); await v.ring(v.page.getByTestId("status"), 4500); } },
    { say: "콘솔에 한 줄을 써서 바로 실행해 볼 수도 있습니다. off()를 부르니 LED가 꺼집니다. 부품이 제대로 연결됐는지 시험할 때 편합니다.", do: async (v) => { await v.console("led.off()"); await v.lit("led", false); await v.wait(1200); await v.console("led.on()"); await v.lit("led"); }, after: 1800 },

    { step: "디버깅", say: "이번에는 일부러 틀려 봅니다. 괄호를 빠뜨리는 실수가 가장 흔합니다. 마지막 괄호를 지우고 실행합니다.", do: async (v) => { await v.replace("on()", "on("); if ((await v.code()).includes("on()")) await v.page.keyboard.press("Delete"); await v.run(); await v.printed("SyntaxError"); }, after: 3600 },
    { say: "콘솔에 SyntaxError가 나왔습니다. 문법이 틀렸다는 뜻이고 몇 번째 줄인지도 알려 줍니다.", do: async (v) => { await v.ring(".side-console", 6500); } },
    { say: "그런데 틀린 곳은 {4번째|네 번째} 줄인데 {5번째|다섯 번째} 줄이라고 합니다. 괄호가 닫히지 않아 다음 줄까지 읽고서야 알아챈 것입니다. 표시된 줄이 멀쩡하면 바로 윗줄을 보세요.", do: async (v) => { await v.wait(3500); await v.ringText("led.on("); await v.wait(5500); await v.ring(null); } },
    { say: "괄호를 다시 넣어 고칩니다.", do: (v) => v.replace("on(", "on()") },
    { say: "핀 번호를 잘못 쓰는 경우도 많습니다. {15를 14로|십오를 십사로} 바꾸고 실행합니다.", do: async (v) => { await v.replace("15", "14"); await v.run(); await v.status("프로그램 끝"); }, after: 1000 },
    { say: "오류는 없는데 LED가 켜지지 않습니다. 문법은 맞아서 파이썬은 잘못을 모릅니다. 이럴 때는 전선을 따라가며 확인합니다.", do: async (v) => { await v.lit("led", false); await v.ring(v.part("led"), 3500); await v.point("a35"); await v.point("a44"); } },
    { say: "전선은 GP15에 꽂혀 있는데 코드는 {14번|십사번} 핀을 켜고 있었습니다. 코드에 쓴 번호와 전선을 꽂은 자리가 같아야 합니다.", do: async (v) => { await v.wait(1500); await v.ringText("14"); await v.wait(4500); await v.ring(null); } },
    { say: "{15로|십오로} 되돌리고 실행하니 LED가 다시 켜집니다.", do: async (v) => { await v.replace("14", "15"); await v.run(); await v.lit("led"); } },

    { step: "확인", say: "이제 실습을 열어 채점해 볼까요? 열기를 누르고 4장의 실습 1을 고릅니다.", do: (v) => v.openBook("꼭 필요한 전기", /실습 1\s*LED 켜기/) },
    { say: "실습에는 방금 만든 것과 같은 회로가 준비되어 있습니다. 여기에 우리가 쓴 코드를 넣고 확인하기를 누릅니다.", do: async (v) => { await v.paste(`${CODE}\n`); await v.wait(1200); await v.check(); }, after: 3200 },
    { say: "두 항목 모두 통과했습니다.", do: (v) => v.ring(v.page.getByTestId("results"), 1800) },
    { step: null, full: { small: "정리", title: "LED 켜기", lines: ["LED는 저항과 함께, 긴 다리를 플러스 쪽으로", "Pin(15, Pin.OUT)으로 핀을 만들고 on()으로 켠다", "오류가 나면 줄 번호부터, 오류가 없으면 전선부터 본다"] },
      say: "LED는 저항과 함께 쓰고 다리 방향을 맞춥니다. 오류가 나오면 줄 번호부터 보세요. 오류도 없이 안 될 때는 전선부터 살펴봅니다." },
  ],
};
