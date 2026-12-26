// Exercises for the textbook's chapters. Each has a goal, a circuit and a few
// lines to start from; "check" runs the student's program with `script`
// (host/judge.mjs) and asks the recording the questions in `checks`. The
// answers, and wrong ones that must fail, are in test/lessons.test.ts.
import type { Script } from "../../../host/judge.mjs";
import { t } from "../i18n";
import { mean, type Rec, type Span } from "./record";

export interface Check {
  label: string;
  /** What went wrong, or null. */
  test: (r: Rec) => string | null;
}

export interface Lesson {
  /** `ch05-1`: chapter and number. */
  id: string;
  title: string;
  goal: string;
  hints: string[];
  /** Of `book/circuits.ts`. */
  circuit: string;
  code: string;
  /** How long the program is watched. */
  seconds: number;
  script: Script;
  /** LEDs the checks look at. */
  leds?: string[];
  checks: Check[];
}

export const chapterOf = (id: string) => id.split("-")[0];

const s = (ms: number) => (ms / 1000).toFixed(2).replace(/\.?0+$/, "");
const long = (p: Span) => p.to - p.from;
const press = (at: number, ms = 150) => ({ at, press: "sw17", for: ms });

/** A blink's end must be seen: what still goes on when the recording stops has no length. */
const whole = (r: Rec, id: string) => r.pulses(id).filter((p) => p.to < r.length);

const never = (id: string) => t("{part|이/가} 한 번도 켜지지 않았습니다.", { part: id });

/** On (or off) all through each of the times. */
function during(id: string, on: boolean, times: [number, number][]) {
  return (r: Rec) => {
    const bad = times.find(([from, to]) => !r.always(id, on, from, to));
    if (!bad) return null;
    const at = { part: id, from: s(bad[0]), to: s(bad[1]) };
    return on ? t("{from}~{to}초에 {part|이/가} 꺼져 있던 때가 있습니다.", at) : t("{from}~{to}초에 {part|이/가} 켜져 있던 때가 있습니다.", at);
  };
}

const START_PIN = "from machine import Pin\nimport time\n\n";
const LED_BUTTON = `${START_PIN}led = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n`;
const here = `# ${t("여기부터 써 보세요")}\n`;

export const LESSONS: Lesson[] = [
  // ------------------------------------------------------------------ 4
  {
    id: "ch04-1",
    title: t("첫 불 켜기"),
    goal: t("GP15에 연결된 LED를 켜고, 프로그램이 끝난 뒤에도 켜진 채로 두세요."),
    hints: [
      t("GP15를 출력으로 쓰려면 Pin(15, Pin.OUT)으로 핀을 만듭니다."),
      t("핀을 HIGH로 만들면 GP15에서 저항과 LED를 지나 GND로 전류가 흐릅니다. on()이나 value(1)을 씁니다."),
    ],
    circuit: "led",
    code: `from machine import Pin\n\n${here}`,
    seconds: 3,
    script: [],
    leds: ["led15"],
    checks: [
      { label: t("LED가 켜진다"), test: (r) => (r.pulses("led15").length ? null : never("led15")) },
      { label: t("1초 뒤에도 계속 켜져 있다"), test: during("led15", true, [[1000, 3000]]) },
    ],
  },
  {
    id: "ch04-2",
    title: t("저항으로 어둡게"),
    goal: t("코드는 그대로 두고 회로만 바꿔서 LED를 절반쯤의 밝기로 줄이세요. 침대 옆 표시등처럼 켜져 있지만 눈부시지 않게 만듭니다."),
    hints: [
      t("회로에서 저항을 골라 속성에서 저항값을 바꿔 보세요. 저항이 커지면 전류가 줄어듭니다."),
      t("빨간 LED에는 약 1.8 V가 걸립니다. 저항에 남는 전압은 약 1.5 V이고, 전류는 1.5 V ÷ 저항값입니다."),
    ],
    circuit: "led",
    code: "from machine import Pin\n\nled = Pin(15, Pin.OUT)\nled.on()\n",
    seconds: 2,
    script: [],
    leds: ["led15"],
    checks: [
      { label: t("LED가 켜져 있다"), test: (r) => (r.level("led15", 1000, 2000) > 0.1 ? null : t("LED가 꺼져 있거나 거의 보이지 않습니다. 저항이 너무 크거나 회로가 끊겼습니다.")) },
      {
        label: t("밝기가 30~70%이다"),
        test: (r) => {
          const b = r.level("led15", 1000, 2000);
          return b >= 0.3 && b <= 0.7 ? null : t("지금 밝기는 {n}%입니다.", { n: Math.round(b * 100) });
        },
      },
      {
        label: t("PWM으로 줄이지 않았다"),
        test: (r) => {
          const v = r.brightness("led15").slice(100);
          return Math.max(...v) - Math.min(...v) < 0.02 && !/PWM/.test(r.source) ? null : t("이번에는 저항값으로 줄여 보세요. PWM은 9장에서 씁니다.");
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 5
  {
    id: "ch05-1",
    title: t("심장 박동 표시등"),
    goal: t("GP15의 LED를 심장이 뛰듯 깜빡이세요. 0.1초 켜고, 0.1초 끄고, 다시 0.1초 켠 다음 0.7초 쉽니다. 한 번에 1초이고 계속 되풀이합니다."),
    hints: [t("켜고 끄는 순서를 그대로 네 줄로 옮긴 뒤 while True: 안에 넣습니다."), t("0.1초는 time.sleep(0.1)이나 time.sleep_ms(100)입니다.")],
    circuit: "leds",
    code: `${START_PIN}led = Pin(15, Pin.OUT)\n\nwhile True:\n    led.on()\n    time.sleep(0.5)\n    led.off()\n    time.sleep(0.5)\n`,
    seconds: 6,
    script: [],
    leds: ["led15"],
    checks: [
      {
        label: t("한 번 켜질 때마다 0.1초이다"),
        test: (r) => {
          const p = whole(r, "led15");
          if (!p.length) return never("led15");
          const bad = p.find((x) => Math.abs(long(x) - 100) > 30);
          return bad ? t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) }) : null;
        },
      },
      {
        label: t("두 번 뛰고 0.7초 쉰다"),
        test: (r) => {
          const p = whole(r, "led15");
          const gaps = p.slice(1).map((x, i) => x.from - p[i].to);
          if (gaps.length < 6) return t("켜진 횟수가 모자랍니다: {n}번", { n: p.length });
          const short = gaps.filter((_, i) => i % 2 === 0);
          const pause = gaps.filter((_, i) => i % 2 === 1);
          const ok = (v: number[], ms: number) => v.every((x) => Math.abs(x - ms) <= 40);
          return ok(short, 100) && ok(pause, 700) ? null : t("꺼져 있던 시간이 차례로 {list}초입니다.", { list: gaps.slice(0, 4).map(s).join(", ") });
        },
      },
    ],
  },
  {
    id: "ch05-2",
    title: t("왔다 갔다 하는 불빛"),
    goal: t("LED 네 개를 GP12, 13, 14, 15, 14, 13, 12 순서로 하나씩 켜서 불빛이 왕복하게 만드세요. 한 칸에 0.1~0.3초씩 머뭅니다."),
    hints: [
      t("핀 네 개를 리스트에 담으면 번호로 고를 수 있습니다: leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]"),
      t("켤 순서도 리스트로 적습니다: 0, 1, 2, 3, 2, 1. 끝에서 같은 LED를 두 번 켜지 않게 여섯 칸입니다."),
    ],
    circuit: "leds",
    code: `${START_PIN}leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\n\n${here}`,
    seconds: 6,
    script: [],
    leds: ["led12", "led13", "led14", "led15"],
    checks: [
      {
        label: t("한 번에 하나만 켜진다"),
        test: (r) => {
          const all = ["led12", "led13", "led14", "led15"].flatMap((id) => r.pulses(id)).sort((a, b) => a.from - b.from);
          if (all.length < 4) return t("LED가 거의 켜지지 않았습니다.");
          const at = all.slice(1).findIndex((p, i) => p.from < all[i].to - 20);
          return at < 0 ? null : t("{at}초에 두 개가 함께 켜져 있었습니다.", { at: s(all[at + 1].from) });
        },
      },
      {
        label: t("끝에서 방향을 바꿔 돌아온다"),
        test: (r) => {
          const order = [12, 13, 14, 15].flatMap((n) => r.pulses(`led${n}`).map((p) => ({ n, at: p.from }))).sort((a, b) => a.at - b.at).map((p) => p.n);
          const want = [12, 13, 14, 15, 14, 13];
          return order.length >= 13 && order.every((n, i) => n === want[i % 6]) ? null : t("켜진 순서: {list}", { list: order.slice(0, 13).join(", ") || "-" });
        },
      },
      {
        label: t("한 칸에 0.1~0.3초 머문다"),
        test: (r) => {
          const p = [12, 13, 14, 15].flatMap((n) => whole(r, `led${n}`));
          const bad = p.find((x) => long(x) < 80 || long(x) > 330);
          if (!p.length) return t("LED가 거의 켜지지 않았습니다.");
          return bad ? t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) }) : null;
        },
      },
    ],
  },
  {
    id: "ch05-3",
    title: t("박자가 다른 두 LED"),
    goal: t("GP12의 LED는 0.3초마다, GP15의 LED는 0.5초마다 켜짐과 꺼짐을 바꾸세요. 두 LED가 서로를 기다리게 하면 안 됩니다."),
    hints: [
      t("sleep(0.3)으로 기다리는 동안에는 다른 일을 못 합니다. time.ticks_ms()로 지금 시각을 보고, 바꿀 때가 된 LED만 바꿉니다."),
      t("LED마다 '마지막으로 바꾼 시각'을 따로 둡니다. time.ticks_diff(now, last)가 300을 넘으면 바꾸고 last에 300을 더합니다."),
    ],
    circuit: "leds",
    code: `${START_PIN}a = Pin(12, Pin.OUT)    # 0.3 s\nb = Pin(15, Pin.OUT)    # 0.5 s\n\n${here}`,
    seconds: 8,
    script: [],
    leds: ["led12", "led15"],
    checks: [["led12", 300], ["led15", 500]].map(([id, ms]) => ({
      label: t("{part|이/가} {n}초마다 바뀐다", { part: id, n: s(Number(ms)) }),
      test: (r: Rec) => {
        const p = whole(r, String(id));
        if (p.length < 4) return t("켜진 횟수가 모자랍니다: {n}번", { n: p.length });
        const changes = p.flatMap((x) => [x.from, x.to]);
        const gaps = changes.slice(1).map((x, i) => x - changes[i]);
        const bad = gaps.findIndex((g) => Math.abs(g - Number(ms)) > 40);
        return bad < 0 ? null : t("{at}초에 바뀐 뒤 {n}초 만에 다시 바뀌었습니다.", { at: s(changes[bad]), n: s(gaps[bad]) });
      },
    })),
  },
  // ------------------------------------------------------------------ 6
  {
    id: "ch06-1",
    title: t("누르는 동안만"),
    goal: t("GP17의 버튼을 누르고 있는 동안만 GP15의 LED를 켜세요. 손을 떼면 바로 꺼집니다."),
    hints: [t("내부 풀업을 쓰므로 누르지 않으면 1, 누르면 0입니다."), t("반복문 안에서 led.value(...)에 버튼 값을 뒤집어 넣습니다. not이나 1 - 값으로 뒤집습니다.")],
    circuit: "button",
    code: `${LED_BUTTON}${here}`,
    seconds: 5,
    script: [press(1000, 800), press(2500, 200), press(3500, 700)],
    leds: ["led15"],
    checks: [
      { label: t("누르지 않으면 꺼져 있다"), test: during("led15", false, [[300, 980], [1950, 2480], [2850, 3480], [4350, 5000]]) },
      { label: t("누르는 동안 켜져 있다"), test: during("led15", true, [[1100, 1780], [2600, 2680], [3600, 4180]]) },
    ],
  },
  {
    id: "ch06-2",
    title: t("스탠드 스위치"),
    goal: t("버튼을 한 번 누르면 LED가 켜지고, 다시 누르면 꺼지게 하세요. 오래 누르고 있어도 한 번만 바뀌어야 합니다."),
    hints: [
      t("'눌려 있는가'가 아니라 '방금 눌렸는가'를 찾습니다. 앞에서 읽은 값이 1이고 지금 읽은 값이 0이면 방금 눌린 것입니다."),
      t("실제 버튼은 누르는 순간 몇 ms 동안 튑니다. 눌린 것을 본 뒤 20 ms쯤 쉬면 여러 번 세지 않습니다."),
    ],
    circuit: "button",
    code: `${LED_BUTTON}${here}`,
    seconds: 7,
    script: [press(1000), press(2000), press(3000, 1500), press(5500, 80)],
    leds: ["led15"],
    checks: [
      { label: t("누르면 켜지고 다시 누르면 꺼진다"), test: (r) => during("led15", false, [[300, 980], [2150, 2980]])(r) ?? during("led15", true, [[1100, 1980]])(r) },
      { label: t("오래 눌러도 한 번만 바뀐다"), test: during("led15", true, [[3100, 5450]]) },
      { label: t("짧게 눌러도 놓치지 않는다"), test: (r) => during("led15", true, [[5300, 5450]])(r) ?? during("led15", false, [[5650, 7000]])(r) },
    ],
  },
  {
    id: "ch06-3",
    title: t("길게 눌러야 켜지는 전원 버튼"),
    goal: t("버튼을 1초 이상 누르고 있으면 LED를 켜고, 켜진 뒤에는 짧게 눌러 끄세요. 꺼져 있을 때 짧게 누르면 아무 일도 없어야 합니다."),
    hints: [
      t("눌리기 시작한 시각을 time.ticks_ms()로 적어 두고, 눌린 채로 1000 ms가 지났는지 봅니다."),
      t("길게 눌러 켠 바로 그 누름으로 다시 꺼지지 않게, 손을 뗄 때까지 기다립니다."),
    ],
    circuit: "button",
    code: `${LED_BUTTON}${here}`,
    seconds: 8,
    script: [press(1000, 300), press(2000, 1800), press(5500, 200), press(6500, 400)],
    leds: ["led15"],
    checks: [
      { label: t("꺼져 있을 때 짧게 누르면 그대로다"), test: during("led15", false, [[300, 2000]]) },
      { label: t("1초쯤 누르고 있으면 켜진다"), test: (r) => during("led15", false, [[2000, 2900]])(r) ?? during("led15", true, [[3200, 3750]])(r) },
      { label: t("손을 떼도 켜져 있다"), test: during("led15", true, [[3850, 5450]]) },
      { label: t("켜진 뒤 짧게 누르면 꺼지고, 꺼진 채로 있다"), test: during("led15", false, [[5900, 8000]]) },
    ],
  },
  // ------------------------------------------------------------------ 7
  {
    id: "ch07-1",
    title: t("바빠도 놓치지 않는 카운터"),
    goal: t("주 프로그램은 1초마다 지금까지 버튼을 누른 횟수를 출력합니다. time.sleep(1)은 그대로 두고, 그 사이에 짧게 누른 것도 빠짐없이 세세요."),
    hints: [
      t("sleep 중에는 버튼을 읽지 못합니다. button.irq(handler=함수, trigger=Pin.IRQ_FALLING)로 누르는 순간 함수가 불리게 합니다."),
      t("함수 안에서 바깥의 count를 바꾸려면 global count가 필요합니다."),
    ],
    circuit: "button",
    code: `${LED_BUTTON}count = 0\n\n# ${t("인터럽트로 count를 늘려 보세요")}\n\nwhile True:\n    print(${t("\"누른 횟수:\"")}, count)\n    time.sleep(1)\n`,
    seconds: 7,
    script: [press(1200, 60), press(1500, 60), press(1800, 60), press(3300, 60), press(4600, 60), press(4900, 60)],
    checks: [
      { label: t("횟수를 되풀이해 출력한다"), test: (r) => (r.numbers().length >= 5 ? null : t("숫자가 있는 줄이 {n}개뿐입니다.", { n: r.numbers().length })) },
      {
        label: t("여섯 번을 모두 센다"),
        test: (r) => {
          const n = r.numbers().at(-1);
          return n === 6 ? null : t("6번 눌렀는데 마지막에 출력한 숫자는 {n}입니다.", { n: n ?? "-" });
        },
      },
      { label: t("누르지 않은 동안에는 늘지 않는다"), test: (r) => (r.numbers(0, 1150).every((n) => n === 0) ? null : t("누르기 전에 벌써 0이 아닙니다.")) },
    ],
  },
  {
    id: "ch07-2",
    title: t("반응 속도 재기"),
    goal: t("프로그램이 시작되고 1~3초 사이에 LED를 켜세요. LED가 켜진 뒤 버튼을 누를 때까지 걸린 시간을 ms 단위로 한 줄에 출력합니다. 시험할 때는 켜지고 230 ms 뒤에 누릅니다."),
    hints: [
      t("LED를 켜면서 시각을 적어 두고, 버튼 인터럽트에서 다시 시각을 읽습니다. time.ticks_diff(나중, 처음)이 걸린 시간입니다."),
      t("인터럽트 함수에서는 시각만 적고 출력은 주 프로그램에서 합니다."),
    ],
    circuit: "button",
    code: `${LED_BUTTON}${here}`,
    seconds: 6,
    script: [{ lit: "led15", after: 230, press: "sw17", for: 150 }],
    leds: ["led15"],
    checks: [
      {
        label: t("1~3초 사이에 LED가 켜진다"),
        test: (r) => {
          const p = r.pulses("led15")[0];
          if (!p) return never("led15");
          return p.from >= 950 && p.from <= 3100 ? null : t("{at}초에 켜졌습니다.", { at: s(p.from) });
        },
      },
      {
        label: t("걸린 시간을 20 ms 안쪽으로 맞힌다"),
        test: (r) => {
          const n = r.numbers(r.raw.pressed[0] ?? Infinity)[0];
          if (n === undefined) return t("버튼을 누른 뒤에 출력한 숫자가 없습니다.");
          return Math.abs(n - 235) <= 20 ? null : t("230 ms 뒤에 눌렀는데 {n|을/를} 출력했습니다.", { n });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 8
  {
    id: "ch08-1",
    title: t("계단 전등"),
    goal: t("버튼을 누르면 GP11의 LED가 켜지고 3초 뒤에 저절로 꺼지게 하세요. 켜져 있는 동안 다시 누르면 그때부터 다시 3초입니다."),
    hints: [
      t("time.sleep(3)으로 기다리면 그동안 누른 것을 모릅니다. 꺼질 시각을 적어 두고 계속 비교합니다."),
      t("꺼질 시각은 time.ticks_add(time.ticks_ms(), 3000)입니다. 버튼이 눌려 있으면 이 값을 새로 고칩니다. Timer.ONE_SHOT 타이머를 다시 시작하는 방법도 있습니다."),
    ],
    circuit: "traffic",
    code: `${START_PIN}light = Pin(11, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n${here}`,
    seconds: 13,
    script: [press(1000, 100), press(6000, 100), press(8000, 100)],
    leds: ["led11"],
    checks: [
      { label: t("누르기 전에는 꺼져 있다"), test: during("led11", false, [[300, 980]]) },
      {
        label: t("3초 동안 켜졌다가 꺼진다"),
        test: (r) => {
          const p = r.pulses("led11")[0];
          if (!p) return never("led11");
          return Math.abs(long(p) - 3050) <= 150 ? null : t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(p.from), n: s(long(p)) });
        },
      },
      { label: t("다시 누르면 3초가 새로 시작된다"), test: (r) => during("led11", true, [[6100, 10950]])(r) ?? during("led11", false, [[11300, 13000]])(r) },
    ],
  },
  {
    id: "ch08-2",
    title: t("스톱워치"),
    goal: t("버튼을 한 번 누르면 재기 시작하고, 다시 누르면 멈추면서 지난 시간을 초 단위로 출력하세요. 소수점 아래 두 자리까지, 예를 들면 2.35처럼 씁니다. 다시 재는 것도 되어야 합니다."),
    hints: [
      t("재고 있는 중인지를 변수 하나로 기억합니다. 멈출 때만 출력합니다."),
      t("ms를 1000으로 나누면 초입니다. \"{:.2f}\".format(값)이 소수점 아래 두 자리로 만듭니다."),
    ],
    circuit: "traffic",
    code: `${START_PIN}button = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n${here}`,
    seconds: 9,
    script: [press(1000, 100), press(3350, 100), press(5000, 100), press(8500, 100)],
    checks: [
      ...[[2.35, 3350, 4900], [3.5, 8500, 9000]].map(([sec, from, to], i) => ({
        label: i ? t("두 번째로 잰 시간이 맞는다") : t("처음 잰 시간이 맞는다"),
        test: (r: Rec) => {
          const n = r.numbers(from, to)[0];
          if (n === undefined) return t("{at}초에 멈췄는데 출력한 숫자가 없습니다.", { at: s(from) });
          return Math.abs(n - sec) <= 0.03 ? null : t("{want}초여야 하는데 {n|을/를} 출력했습니다.", { want: sec, n });
        },
      })),
      {
        label: t("소수점 아래 두 자리까지 쓴다"),
        test: (r) => {
          const l = r.lines.filter((x) => x.at >= 3350 && /\d/.test(x.text));
          const bad = l.find((x) => !/\d\.\d\d(?!\d)/.test(x.text));
          return l.length && !bad ? null : t("출력한 줄: {text}", { text: bad?.text ?? "-" });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 9
  {
    id: "ch09-1",
    title: t("숨 쉬는 LED"),
    goal: t("GP15의 LED가 천천히 밝아졌다가 천천히 어두워지기를 되풀이하게 하세요. 한 번 밝아졌다 어두워지는 데 2~5초가 걸립니다."),
    hints: [t("PWM(Pin(15), freq=1000)을 만들고 duty_u16()을 0에서 65535까지 조금씩 바꿉니다."), t("올라가는 for문과 내려가는 for문을 while True: 안에 차례로 둡니다. 한 번에 바꾸는 폭이 작을수록 부드럽습니다.")],
    circuit: "pwm",
    code: `from machine import Pin, PWM\nimport time\n\nled = PWM(Pin(15), freq=1000)\n\n${here}`,
    seconds: 14,
    script: [],
    leds: ["led15"],
    checks: [
      {
        label: t("거의 꺼질 때와 가장 밝을 때가 있다"),
        test: (r) => {
          const v = r.brightness("led15").slice(50);
          const [low, high] = [Math.min(...v), Math.max(...v)];
          return low < 0.08 && high > 0.8 ? null : t("밝기가 {a}%와 {b}% 사이에서 움직입니다.", { a: Math.round(low * 100), b: Math.round(high * 100) });
        },
      },
      {
        label: t("밝기가 갑자기 뛰지 않는다"),
        test: (r) => {
          const v = r.brightness("led15");
          const at = v.findIndex((x, i) => i >= 50 && Math.abs(x - v[i - 5]) > 0.2);
          return at < 0 ? null : t("{at}초에 밝기가 {a}%에서 {b}%로 뛰었습니다.", { at: s(at * r.raw.step), a: Math.round(v[at - 5] * 100), b: Math.round(v[at] * 100) });
        },
      },
      {
        label: t("2~5초마다 되풀이한다"),
        test: (r) => {
          const v = r.brightness("led15");
          const tops: number[] = [];
          let up = false;
          v.forEach((x, i) => {
            if (x > 0.6 && !up) tops.push(i * r.raw.step);
            up = x > 0.6 || (up && x > 0.3);
          });
          if (tops.length < 3) return t("밝아진 횟수가 {n}번입니다.", { n: tops.length });
          const period = mean(tops.slice(1).map((x, i) => x - tops[i]));
          return period >= 1900 && period <= 5100 ? null : t("한 번에 {n}초가 걸립니다.", { n: s(period) });
        },
      },
    ],
  },
  {
    id: "ch09-2",
    title: t("3단 밝기 스탠드"),
    goal: t("버튼을 누를 때마다 GP15의 LED가 꺼짐 → 약하게 → 세게 → 꺼짐으로 바뀌게 하세요. 약할 때는 20% 안팎, 셀 때는 100%입니다."),
    hints: [t("듀티 값을 리스트에 담습니다: levels = [0, 13000, 65535]"), t("누를 때마다 번호를 하나 늘리고, 끝까지 가면 0으로 돌아갑니다: i = (i + 1) % len(levels)")],
    circuit: "pwm",
    code: `from machine import Pin, PWM\nimport time\n\nled = PWM(Pin(15), freq=1000, duty_u16=0)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n${here}`,
    seconds: 9,
    script: [press(1000), press(2500), press(4000), press(5500), press(7000)],
    leds: ["led15"],
    checks: (
      [
        [t("처음에는 꺼져 있다"), 0, 0.02, [[300, 950]]],
        [t("첫 번째와 네 번째 누름: 약하게"), 0.1, 0.35, [[1300, 2450], [5800, 6950]]],
        [t("두 번째와 다섯 번째 누름: 세게"), 0.9, 1.1, [[2800, 3950], [7300, 9000]]],
        [t("세 번째 누름: 꺼짐"), 0, 0.02, [[4300, 5450]]],
      ] as [string, number, number, [number, number][]][]
    ).map(([label, low, high, times]) => ({
      label,
      test: (r) => {
        for (const [from, to] of times) {
          const b = r.level("led15", from, to);
          if (b < low || b > high) return t("{from}~{to}초의 밝기가 {n}%입니다.", { from: s(from), to: s(to), n: Math.round(b * 100) });
        }
        return null;
      },
    })),
  },
  {
    id: "ch09-3",
    title: t("딩동 초인종"),
    goal: t("버튼을 누르면 GP18의 부저가 미(659 Hz)와 도(523 Hz)를 차례로 0.4초쯤씩 울리고 조용해지게 하세요. 누를 때마다 한 번씩 울립니다."),
    hints: [t("PWM의 freq()로 음높이를, duty_u16(32768)로 소리를 냅니다. duty_u16(0)이면 조용합니다."), t("소리 내기를 함수 하나로 묶고, 버튼이 방금 눌렸을 때 부릅니다.")],
    circuit: "pwm",
    code: `from machine import Pin, PWM\nimport time\n\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\nbuzzer = PWM(Pin(18), freq=659, duty_u16=0)\n\n${here}`,
    seconds: 7,
    script: [press(1000), press(4000)],
    checks: [
      { label: t("누르기 전에는 조용하다"), test: (r) => (r.tones("buzzer18").every((x) => x.from >= 950) ? null : t("시작하자마자 소리가 납니다.")) },
      ...[1000, 4000].map((at, i) => ({
        label: i ? t("두 번째로 눌러도 울린다") : t("미와 도가 차례로 울린다"),
        test: (r: Rec) => {
          const tones = r.tones("buzzer18").filter((x) => x.from >= at && x.from < at + 2900);
          const heard = tones.map((x) => `${Math.round(x.hz)} Hz ${s(long(x))}${t("초")}`).join(", ") || t("없음");
          const ok = tones.length === 2 && [659, 523].every((hz, k) => Math.abs(tones[k].hz - hz) < hz * 0.02 && long(tones[k]) >= 250 && long(tones[k]) <= 600);
          return ok ? null : t("들린 소리: {list}", { list: heard });
        },
      })),
    ],
  },
  // ------------------------------------------------------------------ 10
  {
    id: "ch10-1",
    title: t("볼륨 눈금"),
    goal: t("GP26의 가변저항 위치를 0~100의 정수로 0.5초마다 한 줄씩 출력하세요. 끝까지 돌리면 정확히 0과 100이 나와야 합니다."),
    hints: [t("ADC(26).read_u16()은 0~65535를 줍니다."), t("먼저 100을 곱하고 65535로 나눈 뒤 round()로 반올림합니다. 끝에서 값이 조금 흔들려도 0과 100이 됩니다.")],
    circuit: "adc",
    code: `from machine import ADC\nimport time\n\npot = ADC(26)\n\n${here}`,
    seconds: 8,
    script: [{ at: 50, set: ["pot26", "position", 0] }, { at: 2000, set: ["pot26", "position", 0.25] }, { at: 4000, set: ["pot26", "position", 0.8] }, { at: 6000, set: ["pot26", "position", 1] }],
    checks: [
      {
        label: t("0.5초마다 정수를 출력한다"),
        test: (r) => {
          const l = r.lines.filter((x) => /\d/.test(x.text));
          if (l.length < 14 || l.length > 18) return t("8초 동안 {n}줄을 출력했습니다.", { n: l.length });
          const bad = l.find((x) => /\d\.\d/.test(x.text));
          return bad ? t("출력한 줄: {text}", { text: bad.text }) : null;
        },
      },
      ...(
        [
          [t("왼쪽 끝에서 0이다"), 600, 1950, 0, 0],
          [t("중간 위치가 맞는다"), 2100, 3950, 25, 2],
          [t("80% 위치가 맞는다"), 4100, 5950, 80, 2],
          [t("오른쪽 끝에서 100이다"), 6100, 8000, 100, 0],
        ] as [string, number, number, number, number][]
      ).map(([label, from, to, want, by]) => ({
        label,
        test: (r: Rec) => {
          const n = r.numbers(from, to);
          if (!n.length) return t("{from}~{to}초에 출력한 숫자가 없습니다.", { from: s(from), to: s(to) });
          const bad = n.find((x) => Math.abs(x - want) > by);
          return bad === undefined ? null : t("맞는 값은 {want}인데 {n|이/가} 나왔습니다.", { want, n: bad });
        },
      })),
    ],
  },
  {
    id: "ch10-2",
    title: t("깜빡이지 않는 수면등"),
    goal: t("GP27의 조도센서 값이 30000보다 작아지면 GP15의 LED를 켜고, 50000보다 커지면 끄세요. 그 사이에서는 켜져 있든 꺼져 있든 그대로 둡니다."),
    hints: [
      t("기준이 하나뿐이면 그 근처에서 값이 흔들릴 때마다 깜빡입니다. 켜는 기준과 끄는 기준을 따로 둡니다."),
      t("if로 켜고 elif로 끕니다. 둘 다 아니면 아무것도 하지 않는 것이 '그대로 두기'입니다."),
    ],
    circuit: "adc",
    code: `from machine import ADC, Pin\nimport time\n\nlight = ADC(27)\nlamp = Pin(15, Pin.OUT)\n\n${here}`,
    seconds: 10,
    script: [{ at: 50, set: ["ldr", "lux", 300] }, { at: 2000, set: ["ldr", "lux", 20] }, { at: 4000, set: ["ldr", "lux", 4] }, { at: 6000, set: ["ldr", "lux", 20] }, { at: 8000, set: ["ldr", "lux", 500] }],
    leds: ["led15"],
    checks: [
      { label: t("밝을 때는 꺼져 있다"), test: during("led15", false, [[700, 1950]]) },
      { label: t("어스름해져도 아직 꺼져 있다"), test: during("led15", false, [[2000, 3950]]) },
      { label: t("어두워지면 켜진다"), test: during("led15", true, [[4600, 5950]]) },
      { label: t("조금 밝아져도 켜져 있다"), test: during("led15", true, [[6000, 7950]]) },
      { label: t("많이 밝아지면 꺼진다"), test: during("led15", false, [[8600, 10000]]) },
    ],
  },
  {
    id: "ch10-3",
    title: t("과열 경고등"),
    goal: t("칩 온도를 재어 1초에 한 번쯤 출력하고, 40도를 넘으면 GP15의 LED를 켜세요. 40도 아래로 내려오면 끕니다."),
    hints: [
      t("ADC(ADC.CORE_TEMP)로 칩 안의 온도센서를 읽습니다. 전압은 read_u16() × 3.3 ÷ 65535입니다."),
      t("온도 = 27 - (전압 - 0.706) ÷ 0.001721 입니다. 읽은 값 하나가 약 0.5도이므로 조금 흔들립니다."),
    ],
    circuit: "adc",
    code: `from machine import ADC, Pin\nimport time\n\nsensor = ADC(ADC.CORE_TEMP)\nled = Pin(15, Pin.OUT)\n\n${here}`,
    seconds: 9,
    script: [{ at: 50, set: ["pico", "temp", 27] }, { at: 3000, set: ["pico", "temp", 50] }, { at: 6000, set: ["pico", "temp", 30] }],
    leds: ["led15"],
    checks: [
      {
        label: t("출력한 온도가 맞는다"),
        test: (r) => {
          for (const [from, to, want] of [[300, 2950, 27], [4200, 5950, 50], [7200, 9000, 30]]) {
            const n = r.numbers(from, to);
            if (!n.length) return t("{from}~{to}초에 출력한 숫자가 없습니다.", { from: s(from), to: s(to) });
            const bad = n.find((x) => Math.abs(x - want) > 2);
            if (bad !== undefined) return t("{want}도인데 {n|이/가} 나왔습니다.", { want, n: bad });
          }
          return null;
        },
      },
      { label: t("40도를 넘으면 켜진다"), test: during("led15", true, [[4200, 5950]]) },
      { label: t("그보다 낮으면 꺼져 있다"), test: during("led15", false, [[300, 2950], [7200, 9000]]) },
    ],
  },
];

export const LESSON_BY_ID: Record<string, Lesson> = Object.fromEntries(LESSONS.map((l) => [l.id, l]));

/** What the check did to the circuit, in words. */
export function story(lesson: Lesson): string[] {
  const names: Record<string, string> = { position: t("가변저항"), lux: t("빛(lux)"), temp: t("칩 온도") };
  return lesson.script.map((x) =>
    "lit" in x
      ? t("{part|이/가} 켜지고 {ms} ms 뒤에 버튼 누름", { part: x.lit, ms: x.after })
      : "press" in x
        ? t("{at}초: 버튼을 {n}초 누름", { at: s(x.at), n: s(x.for) })
        : t("{at}초: {what} {value}", { at: s(x.at), what: names[x.set[1]], value: x.set[1] === "position" ? `${Math.round(Number(x.set[2]) * 100)}%` : x.set[2] }),
  );
}

export interface Result {
  label: string;
  problem: string | null;
}

/** What the page shows after a check: each goal, and first whatever kept the program from running. */
export function grade(lesson: Lesson, r: Rec): Result[] {
  const first: Result[] = [];
  if (r.error) first.push({ label: t("오류 없이 돈다"), problem: r.error });
  const lost = (lesson.leds ?? []).filter((id) => !r.has(id));
  if (lost.length) first.push({ label: t("회로에 필요한 부품이 있다"), problem: t("없는 부품: {list}", { list: lost.join(", ") }) });
  return [...first, ...lesson.checks.map((c) => ({ label: c.label, problem: c.test(r) }))];
}
