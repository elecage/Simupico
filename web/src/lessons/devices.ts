// Chapters 11 to 22: buses, displays, sensors, motors, PIO, tasks and sleep.
import { t } from "../i18n";
import { during, first, here, long, never, press, printed, s, START_PIN, uses, whole, type Lesson } from "./common";
import type { Rec } from "./record";

/** A servo's horn follows the pulse width; how far exactly differs from servo to servo. */
const SERVO_OFF = 12;

const deg = (n: number) => Math.round(n);

/** Where a servo stands at each of the times. */
const stands = (id: string, want: number, times: number[]) => (r: Rec) => {
  const bad = times.find((ms) => Math.abs(r.angle(id, ms) - want) > SERVO_OFF);
  return bad === undefined ? null : t("{at}초에 {want}도여야 하는데 {n}도입니다.", { at: s(bad), want, n: deg(r.angle(id, bad)) });
};

/** Degrees turned between two times. */
const turned = (r: Rec, id: string, from: number, to: number) => r.angle(id, to) - r.angle(id, from);

const range = (from: number, to: number, step: number) => Array.from({ length: Math.floor((to - from) / step) + 1 }, (_, i) => from + i * step);

const I2C_BUS = "i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)\n";
const OLED = `from machine import ADC, I2C, Pin\nimport ssd1306\nimport time\n\n${I2C_BUS}oled = ssd1306.SSD1306_I2C(128, 64, i2c)\n`;
const SD = `from machine import SPI, Pin\nimport sdcard\nimport time\nimport vfs\n\nspi = SPI(1, sck=Pin(10), mosi=Pin(11), miso=Pin(12))\nvfs.mount(sdcard.SDCard(spi, Pin(9, Pin.OUT, value=1)), "/sd")\n\n`;

/** The first number printed after each start of the board. */
const perStart = (r: Rec) => r.raw.starts.map((at, i) => r.numbers(at, r.raw.starts[i + 1] ?? Infinity)[0]);

/** What work() of ch21-2 returns. */
const WORK = 5999995;
const SENTENCES = ["T=23.5", "T=24.0", "T=24.5", "T=25.0"];
const onSd = uses(/["']\/sd\//, t("파일 이름이 /sd/로 시작해야 SD 카드에 저장됩니다."));

/** All eight LEDs in a colour: `main` is the channel that must stand out. */
const ring = (main: number, name: string, at: number) => (r: Rec) => {
  const c = r.colors("ring", at);
  const good = c.length === 8 && c.every((x) => x[main] >= 10 && x.every((v, i) => i === main || v * 2 < x[main]));
  return good ? null : t("{at}초에 LED 8개가 모두 {color}이어야 합니다.", { at: s(at), color: name });
};

/** A LED that keeps changing every `half` ms, on and off. */
const steady = (id: string, half: number) => (r: Rec) => {
  const p = r.pulses(id);
  if (p.length < 6) return p.length ? t("깜빡인 횟수가 모자랍니다: {n}번", { n: p.length }) : never(id);
  // The first and the last may be cut short.
  for (let i = 1; i < p.length - 1; i++) {
    if (Math.abs(long(p[i]) - half) > 40) return t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(p[i].from), n: s(long(p[i])) });
    const off = p[i + 1].from - p[i].to;
    if (Math.abs(off - half) > 40) return t("{at}초에는 {n}초 동안 꺼져 있었습니다.", { at: s(p[i].to), n: s(off) });
  }
  return null;
};

/** Every move of a motor (degrees): what it turns before standing for 0.2 s. */
function moves(r: Rec, id: string): number[] {
  const a = r.angles(id);
  const out: number[] = [];
  let from = 0;
  let last = -1;
  a.forEach((x, i) => {
    if (i && Math.abs(x - a[i - 1]) > 0.02) {
      if (last < 0) from = a[i - 1];
      last = i;
    } else if (last >= 0 && (i - last) * r.raw.step >= 200) {
      out.push(x - from);
      last = -1;
    }
  });
  if (last >= 0) out.push(a.at(-1)! - from);
  return out;
}

export const DEVICES: Lesson[] = [
  // ------------------------------------------------------------------ 11
  {
    id: "ch11-1",
    title: t("글자로 켜는 전등"),
    goal: t("시리얼 콘솔에서 on을 보내면 GP15의 LED가 켜지고 off를 보내면 꺼지게 하세요. 대문자로 보내도 됩니다. 모르는 말을 받으면 물음표로 시작하는 줄을 출력하고 LED는 그대로 둡니다."),
    hints: [t("input()은 한 줄이 올 때까지 기다렸다가 그 줄을 돌려줍니다. while True: 안에서 되풀이합니다."), t("받은 글자에 .strip().lower()를 붙이면 앞뒤 공백이 없어지고 소문자가 됩니다.")],
    circuit: "led",
    code: `${START_PIN}led = Pin(15, Pin.OUT)\n\nword = input()\nprint(word)\n`,
    seconds: 5,
    script: [{ at: 500, type: "on\r" }, { at: 1500, type: "off\r" }, { at: 2500, type: "ON\r" }, { at: 3500, type: "hello\r" }],
    needs: ["led15"],
    checks: [
      { label: t("on을 받으면 켜진다"), test: first(during("led15", false, [[100, 500]]), during("led15", true, [[700, 1500]])) },
      { label: t("off를 받으면 꺼진다"), test: during("led15", false, [[1700, 2500]]) },
      { label: t("대문자도 알아듣는다"), test: during("led15", true, [[2700, 3500]]) },
      {
        label: t("모르는 말에는 물음표로 답하고 LED는 그대로 둔다"),
        test: (r) => (r.lines.some((l) => l.at >= 3500 && /^\?/.test(l.text)) ? during("led15", true, [[3500, 5000]])(r) : t("hello를 받은 뒤에 물음표로 시작하는 줄이 없습니다.")),
      },
    ],
  },
  {
    id: "ch11-2",
    title: t("조각난 문장 이어 붙이기"),
    goal: t("UART0으로 T=23.5 같은 문장이 한 줄씩 들어옵니다. 그런데 한 줄이 여러 조각으로 나뉘어 옵니다. 줄이 다 모였을 때만 그 줄을 한 번 출력하세요. 문장은 모두 4개입니다."),
    hints: [
      t("uart.read()가 돌려준 조각을 바로 출력하지 말고 buf에 이어 붙입니다. 온 것이 없으면 None입니다."),
      t("buf에 줄바꿈 b\"\\n\"이 있으면 line, buf = buf.split(b\"\\n\", 1)로 한 줄을 떼어 냅니다. 한꺼번에 두 줄이 올 수도 있으니 while로 되풀이합니다."),
    ],
    circuit: "uart",
    code: `from machine import Pin, Timer, UART
import time

# ---- ${t("센서 장치 역할: 고치지 마세요")} ----
sensor = UART(1, 9600, tx=Pin(4), rx=Pin(5))
pieces = [b"T=2", b"3.5\\nT=", b"24", b".0\\nT=24.5\\nT", b"=25.", b"0\\n"]
Timer(period=300, callback=lambda _: pieces and sensor.write(pieces.pop(0)))
# ------------------------------------------

uart = UART(0, 9600, tx=Pin(0), rx=Pin(1))
buf = b""

while True:
    data = uart.read()
    if data:
        print(data)
    time.sleep_ms(20)
`,
    seconds: 4,
    script: [],
    checks: [
      {
        label: t("조각을 따로 출력하지 않는다"),
        test: (r) => {
          const bad = r.lines.find((l) => l.text && !SENTENCES.includes(l.text));
          return bad ? t("출력한 줄: {text}", { text: bad.text }) : null;
        },
      },
      {
        label: t("네 문장을 순서대로 한 번씩 출력한다"),
        test: (r) => {
          const got = r.lines.map((l) => l.text).filter((x) => SENTENCES.includes(x));
          return got.join() === SENTENCES.join() ? null : t("출력한 문장: {list}", { list: got.join(", ") || t("없음") });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 12
  {
    id: "ch12-1",
    title: t("0.25도까지 읽기"),
    goal: t("DS3231에는 온도계도 들어 있습니다. 레지스터를 직접 읽어 온도를 0.5초마다 한 줄씩, 0.25도 단위까지 출력하세요."),
    hints: [
      t("온도는 0x11번과 0x12번 레지스터에 있습니다. i2c.readfrom_mem(0x68, 0x11, 2)로 두 바이트를 한 번에 읽습니다."),
      t("첫 바이트는 정수 부분이고, 둘째 바이트의 맨 위 두 비트가 0.25도의 개수입니다. data[0] + (data[1] >> 6) * 0.25"),
    ],
    circuit: "rtc",
    code: `from machine import I2C, Pin\nimport time\n\n${I2C_BUS}\nwhile True:\n    data = i2c.readfrom_mem(0x68, 0x11, 2)\n    print(data[0])\n    time.sleep(0.5)\n`,
    seconds: 6,
    script: [{ at: 10, set: ["rtc", "temp", 21.5] }, { at: 2000, set: ["rtc", "temp", 28.75] }, { at: 4000, set: ["rtc", "temp", 19.25] }],
    needs: ["rtc"],
    checks: [
      { label: t("{n}도를 읽는다", { n: 21.5 }), test: printed(21.5, 600, 2000, 0.01) },
      { label: t("{n}도를 읽는다", { n: 28.75 }), test: printed(28.75, 2600, 4000, 0.01) },
      { label: t("{n}도를 읽는다", { n: 19.25 }), test: printed(19.25, 4600, 6000, 0.01) },
    ],
  },
  {
    id: "ch12-2",
    title: t("30초마다 바뀌는 신호등"),
    goal: t("DS3231의 시각에 맞춰 매분 0~29초에는 GP15의 LED를 켜고 30~59초에는 끄세요. 시계는 00초에서 시작합니다."),
    hints: [
      t("초는 0번 레지스터에 있습니다. i2c.readfrom_mem(0x68, 0, 1)[0]으로 읽습니다."),
      t("초는 BCD입니다. 25초는 0x25로 들어 있어서 그대로 쓰면 37이 됩니다. (b >> 4) * 10 + (b & 0x0F)로 바꿉니다."),
    ],
    circuit: "rtc",
    code: `from machine import I2C, Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n${I2C_BUS}\nwhile True:\n    b = i2c.readfrom_mem(0x68, 0, 1)[0]\n    print(b)\n    time.sleep(0.5)\n`,
    seconds: 70,
    script: [],
    needs: ["rtc", "led15"],
    checks: [
      { label: t("0~29초에 켜져 있다"), test: during("led15", true, [[2000, 29900]]) },
      { label: t("30~59초에 꺼져 있다"), test: during("led15", false, [[31200, 59900]]) },
      { label: t("다음 분에 다시 켜진다"), test: during("led15", true, [[61200, 70000]]) },
    ],
  },
  // ------------------------------------------------------------------ 13
  {
    id: "ch13-1",
    title: t("전원을 꺼도 남는 숫자"),
    goal: t("보드가 켜진 횟수를 SD 카드의 파일에 기억하고, 켜질 때마다 그 숫자를 출력하세요. 처음에는 1, 다음에는 2입니다. 확인할 때 전원을 두 번 껐다 켭니다."),
    hints: [
      t("파일을 읽고, 1을 더하고, 다시 씁니다. 숫자는 int(f.read())로 읽고 str(n)으로 씁니다."),
      t("처음에는 파일이 없어서 open()에서 OSError가 납니다. try와 except OSError로 받아 0부터 시작합니다."),
    ],
    circuit: "sd",
    code: `${SD}n = 1\nprint(n)\n`,
    seconds: 6,
    script: [{ at: 2000, restart: 500 }, { at: 4000, restart: 500 }],
    needs: ["sd"],
    checks: [
      { label: t("처음에는 1이다"), test: (r) => (perStart(r)[0] === 1 ? null : t("출력한 숫자: {n}", { n: perStart(r)[0] ?? t("없음") })) },
      {
        label: t("켤 때마다 1씩 늘어난다"),
        test: (r) => (perStart(r).join() === "1,2,3" ? null : t("켤 때마다 출력한 숫자: {list}", { list: perStart(r).map((n) => n ?? t("없음")).join(", ") })),
      },
      { label: t("SD 카드에 저장한다"), test: onSd },
    ],
  },
  {
    id: "ch13-2",
    title: t("갑자기 꺼져도 남는 기록"),
    goal: t("켜지면 먼저 /sd/log.csv에 몇 줄이 있는지 출력하고, 그 뒤로 0.5초마다 한 줄씩 덧붙이세요. 언제 전원이 끊겨도 그때까지 쓴 줄은 남아야 합니다."),
    hints: [
      t("open(path, \"a\")는 있던 내용 뒤에 이어 씁니다. \"w\"로 열면 앞의 기록이 지워집니다."),
      t("write()한 내용은 메모리에 모였다가 나중에 카드로 갑니다. 한 줄마다 파일을 닫거나 f.flush()를 호출하면 바로 저장됩니다."),
    ],
    circuit: "sd",
    code: `${SD}PATH = "/sd/log.csv"\n\nf = open(PATH, "w")\nwhile True:\n    f.write("{}\\n".format(time.ticks_ms()))\n    time.sleep(0.5)\n`,
    seconds: 9,
    script: [{ at: 3200, restart: 500 }, { at: 6900, restart: 500 }],
    needs: ["sd"],
    checks: [
      { label: t("처음에는 0줄이다"), test: (r) => (perStart(r)[0] === 0 ? null : t("출력한 숫자: {n}", { n: perStart(r)[0] ?? t("없음") })) },
      {
        label: t("전원이 끊기기 전에 쓴 줄이 남아 있다"),
        test: (r) => {
          const n = perStart(r)[1];
          return n >= 5 && n <= 8 ? null : t("3.2초 동안 6줄쯤 썼어야 하는데, 다시 켰을 때 출력한 숫자는 {n}입니다.", { n: n ?? t("없음") });
        },
      },
      {
        label: t("다시 켜져도 앞의 기록에 이어 쓴다"),
        test: (r) => {
          const [, a, b] = perStart(r);
          return b >= a + 4 ? null : t("켤 때마다 출력한 숫자: {list}", { list: perStart(r).map((n) => n ?? t("없음")).join(", ") });
        },
      },
      { label: t("SD 카드에 저장한다"), test: onSd },
    ],
  },
  // ------------------------------------------------------------------ 14
  {
    id: "ch14-1",
    title: t("가로 막대 계기판"),
    goal: t("OLED의 세로 32~47줄에 왼쪽 끝에서 시작하는 꽉 찬 막대를 그리세요. 길이는 GP26의 가변저항을 따라 0에서 화면 폭 전체(128)까지 바뀝니다. 돌리면 0.3초 안에 따라와야 합니다."),
    hints: [
      t("fill_rect(x, y, 폭, 높이, 1)이 꽉 찬 사각형입니다. 폭은 값 * 128 // 65535로 구합니다."),
      t("막대가 짧아질 때 앞의 그림이 남지 않게, 그리기 전에 oled.fill(0)으로 지웁니다. show()를 호출해야 화면에 나옵니다."),
    ],
    circuit: "oled",
    code: `${OLED}pot = ADC(26)\n\noled.fill_rect(0, 32, 40, 16, 1)\noled.show()\n`,
    seconds: 5,
    script: [{ at: 10, set: ["pot26", "position", 0.25] }, { at: 1500, set: ["pot26", "position", 1] }, { at: 2700, set: ["pot26", "position", 0.6] }, { at: 3900, set: ["pot26", "position", 0] }],
    needs: ["oled"],
    checks: ([[0.25, 1450], [1, 2650], [0.6, 3850], [0, 4950]] as const).map(([share, at]) => ({
      label: t("{n}%일 때 막대가 {px}칸이다", { n: share * 100, px: Math.round(share * 128) }),
      test: (r: Rec) => {
        const columns = r.picture("oled", at)?.columns(32, 48);
        if (!columns) return t("화면에 아무것도 나오지 않았습니다.");
        const n = columns.findIndex((c) => c < 16);
        const length = n < 0 ? 128 : n;
        if (Math.abs(length - share * 128) > 3) return t("왼쪽 끝부터 꽉 찬 칸은 {n}개입니다.", { n: length });
        return columns.slice(length + 1).some((c) => c > 0) ? t("막대의 오른쪽에 지워지지 않은 점이 있습니다.") : null;
      },
    })),
  },
  {
    id: "ch14-2",
    title: t("튕기는 공"),
    goal: t("OLED에 8×8 크기의 꽉 찬 사각형 공을 그려 왼쪽 끝과 오른쪽 끝 사이를 오가게 하세요. 지나간 자리에 흔적이 남지 않고, 화면 밖으로 나가지도 않습니다. 한 번 건너는 데 1~4초가 걸립니다."),
    hints: [
      t("공의 위치 x와 한 번에 움직일 칸수 dx를 변수로 둡니다. x += dx로 옮기고, 끝에 닿으면 dx = -dx로 방향을 바꿉니다."),
      t("공의 폭이 8이므로 x는 0에서 120까지입니다. 한 번에 3칸쯤 움직이면 화면을 보내는 시간까지 더해도 넉넉합니다."),
    ],
    circuit: "oled",
    code: `${OLED}\nx = 0\nwhile True:\n    oled.fill_rect(x, 28, 8, 8, 1)\n    oled.show()\n    x += 3\n    time.sleep_ms(20)\n`,
    seconds: 14,
    script: [],
    needs: ["oled"],
    checks: [
      {
        label: t("지나간 자리에 흔적이 없다"),
        test: (r) => {
          for (const { at, picture } of r.pictures("oled")) {
            // While a picture is being sent the old ball and the new one both show.
            const lit = picture.columns().flatMap((c, x) => (c ? [x] : []));
            if (lit.length && lit.at(-1)! - lit[0] > 40) return t("{at}초에 공 말고 다른 점도 켜져 있습니다.", { at: s(at) });
          }
          return null;
        },
      },
      {
        label: t("화면 밖으로 나가지 않는다"),
        test: (r) => {
          const shown = r.pictures("oled").map(({ at, picture }) => ({ at, n: picture.columns().reduce((a, b) => a + b, 0) }));
          const from = shown.findIndex(({ n }) => n >= 60);
          if (from < 0) return t("화면에 8×8 크기의 공이 보이지 않습니다.");
          const bad = shown.slice(from).find(({ n }) => n < 56);
          return bad ? t("{at}초에 공이 화면에 다 보이지 않습니다.", { at: s(bad.at) }) : null;
        },
      },
      {
        label: t("1~4초마다 반대쪽 끝에 닿는다"),
        test: (r) => {
          const ends: { at: number; left: boolean }[] = [];
          for (const { at, picture } of r.pictures("oled")) {
            const c = picture.columns();
            for (const left of [true, false]) if ((left ? c.slice(0, 4) : c.slice(124)).some((n) => n > 0) && ends.at(-1)?.left !== left) ends.push({ at, left });
          }
          if (ends.length < 4) return t("양쪽 끝에 닿은 횟수: {n}", { n: ends.length });
          const gaps = ends.slice(1).map((e, i) => e.at - ends[i].at);
          const bad = gaps.find((g) => g < 900 || g > 4200);
          return bad === undefined ? null : t("건너는 데 {n}초가 걸립니다.", { n: s(bad) });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 15
  {
    id: "ch15-1",
    title: t("센티미터 자"),
    goal: t("초음파 센서로 거리를 재서 0.5초마다 cm로 한 줄씩 출력하세요. TRIG는 GP3, ECHO는 GP2입니다. 라이브러리 없이 직접 재 봅니다."),
    hints: [
      t("TRIG를 10 µs 동안 HIGH로 올렸다가 내리면 소리가 나갑니다. 그다음 time_pulse_us(echo, 1, 30000)이 ECHO가 HIGH인 시간을 µs로 돌려줍니다."),
      t("소리는 1 µs에 0.0343 cm를 갑니다. 갔다가 돌아온 시간이므로 2로 나눕니다."),
    ],
    circuit: "sonic",
    code: `from machine import Pin, time_pulse_us\nimport time\n\ntrig = Pin(3, Pin.OUT, value=0)\necho = Pin(2, Pin.IN)\n\n${here}`,
    seconds: 6,
    script: [{ at: 10, set: ["sonar", "distance", 80] }, { at: 2000, set: ["sonar", "distance", 12] }, { at: 4000, set: ["sonar", "distance", 260] }],
    needs: ["sonar"],
    checks: [[80, 600, 2000], [12, 2600, 4000], [260, 4600, 6000]].map(([want, from, to]) => ({
      label: t("{n} cm를 맞게 잰다", { n: want }),
      test: printed(want, from, to, Math.max(1, want * 0.03)),
    })),
  },
  {
    id: "ch15-2",
    title: t("후진 경보음"),
    goal: t("물체가 50 cm보다 멀면 조용하고, 20~50 cm이면 삐삐 끊어서 울리고, 20 cm보다 가까우면 끊지 않고 울리게 하세요. 부저는 GP18입니다. 거리가 바뀌면 0.5초 안에 소리도 바뀌어야 합니다."),
    hints: [
      t("ultrasonic 라이브러리의 HCSR04(3, 2).distance_cm()이 거리를 돌려줍니다."),
      t("끊어지는 소리는 0.1초 울리고 0.1초 쉬면서 매번 거리를 다시 잽니다. 가까우면 끄지 않고 다시 재기만 합니다."),
    ],
    circuit: "sonic",
    code: `from machine import PWM, Pin\nfrom ultrasonic import HCSR04\nimport time\n\nsensor = HCSR04(3, 2)\nbuzzer = PWM(Pin(18), freq=2000, duty_u16=0)\n\nwhile True:\n    print(sensor.distance_cm())\n    time.sleep(0.1)\n`,
    seconds: 9,
    script: [{ at: 10, set: ["sonar", "distance", 120] }, { at: 2000, set: ["sonar", "distance", 35] }, { at: 4500, set: ["sonar", "distance", 10] }, { at: 7000, set: ["sonar", "distance", 90] }],
    needs: ["sonar", "buzzer18"],
    checks: [
      { label: t("멀면 조용하다"), test: (r) => (r.sounding("buzzer18", 500, 2000) ? t("{at} cm인데 소리가 납니다.", { at: 120 }) : r.sounding("buzzer18", 7600, 9000) ? t("{at} cm인데 소리가 납니다.", { at: 90 }) : null) },
      {
        label: t("20~50 cm이면 끊어서 울린다"),
        test: (r) => {
          const share = r.sounding("buzzer18", 2600, 4500);
          const beeps = r.beeps("buzzer18", 2600, 4500);
          return beeps >= 3 && share > 0.1 && share < 0.9 ? null : t("{from}~{to}초에 {n}번 울렸습니다.", { from: 2.6, to: 4.5, n: beeps });
        },
      },
      {
        label: t("20 cm보다 가까우면 끊지 않고 울린다"),
        test: (r) => {
          const share = r.sounding("buzzer18", 5100, 7000);
          return share > 0.99 ? null : t("{from}~{to}초 중 {n}%만 울렸습니다.", { from: 5.1, to: 7, n: Math.round(share * 100) });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 16
  {
    id: "ch16-1",
    title: t("색으로 보는 온도"),
    goal: t("GP8의 DS18B20으로 온도를 재서 GP22의 NeoPixel 8개를 모두 한 색으로 켜세요. 18도보다 낮으면 파랑, 26도보다 높으면 빨강, 그 사이는 초록입니다. 눈부시지 않게 어느 색이든 값이 60을 넘지 않게 합니다."),
    hints: [
      t("ds.convert_temp()를 호출하고 0.75초 기다린 뒤 ds.read_temp(rom)으로 읽습니다."),
      t("np.fill((0, 40, 0))은 여덟 개를 모두 초록으로 정합니다. np.write()를 호출해야 LED로 나갑니다."),
    ],
    circuit: "sensors",
    code: `from machine import Pin\nimport ds18x20\nimport neopixel\nimport onewire\nimport time\n\nds = ds18x20.DS18X20(onewire.OneWire(Pin(8)))\nrom = ds.scan()[0]\nnp = neopixel.NeoPixel(Pin(22), 8)\n\n${here}`,
    seconds: 9,
    script: [{ at: 10, set: ["ds18b20", "temp", 22] }, { at: 3000, set: ["ds18b20", "temp", 9] }, { at: 6000, set: ["ds18b20", "temp", 31] }],
    needs: ["ds18b20", "ring"],
    checks: [
      { label: t("{n}도에서 {color}이다", { n: 22, color: t("초록") }), test: ring(1, t("초록"), 2950) },
      { label: t("{n}도에서 {color}이다", { n: 9, color: t("파랑") }), test: ring(2, t("파랑"), 5950) },
      { label: t("{n}도에서 {color}이다", { n: 31, color: t("빨강") }), test: ring(0, t("빨강"), 8950) },
      {
        label: t("눈부시지 않다"),
        test: (r) => {
          const top = Math.max(0, ...[2950, 5950, 8950].flatMap((at) => r.colors("ring", at).flat()));
          return top <= 60 ? null : t("가장 큰 색 값은 {n}입니다.", { n: top });
        },
      },
    ],
  },
  {
    id: "ch16-2",
    title: t("습도 막대"),
    goal: t("AHT20으로 습도를 재서 NeoPixel 8개를 막대처럼 씁니다. 0%이면 하나도 켜지 않고 100%이면 모두 켜며, 앞에서부터 습도만큼 켜세요. 50%이면 4개입니다."),
    hints: [
      t("thsensor 라이브러리의 AHT20(i2c).measure()가 온도와 습도를 함께 돌려줍니다."),
      t("켤 개수는 round(습도 * 8 / 100)입니다. for i in range(8):에서 i가 개수보다 작으면 켜고 아니면 (0, 0, 0)으로 끕니다."),
    ],
    circuit: "sensors",
    code: `from machine import I2C, Pin\nfrom thsensor import AHT20\nimport neopixel\nimport time\n\n${I2C_BUS}sensor = AHT20(i2c)\nnp = neopixel.NeoPixel(Pin(22), 8)\n\nwhile True:\n    temp, humidity = sensor.measure()\n    print(humidity)\n    time.sleep(0.5)\n`,
    seconds: 8,
    script: [{ at: 10, set: ["aht20", "humidity", 50] }, { at: 2000, set: ["aht20", "humidity", 88] }, { at: 4000, set: ["aht20", "humidity", 25] }, { at: 6000, set: ["aht20", "humidity", 1] }],
    needs: ["ring"],
    checks: [[50, 4, 1950], [88, 7, 3950], [25, 2, 5950], [1, 0, 7950]].map(([percent, n, at]) => ({
      label: t("{n}%에서 {k}개가 켜진다", { n: percent, k: n }),
      test: (r: Rec) => {
        const on = r.colors("ring", at).flatMap((c, i) => (c.some((v) => v > 0) ? [i + 1] : []));
        const got = on.join(", ") || t("없음");
        if (at < 6000 && !r.raw.pixels.ring?.length) return t("켜진 LED: {list}", { list: got });
        // Nothing lit is only right if something was lit before.
        const ever = r.raw.pixels.ring?.some(([, leds]) => leds.some((v) => v > 0));
        return ever && on.length === n && on.every((v, i) => v === i + 1) ? null : t("켜진 LED: {list}", { list: got });
      },
    })),
  },
  // ------------------------------------------------------------------ 17
  {
    id: "ch17-1",
    title: t("주차장 차단기"),
    goal: t("GP4의 서보가 차단기입니다. 평소에는 0도로 내려가 있다가, GP17의 버튼을 누르면 90도로 올라가고 3초 뒤에 다시 내려오게 하세요."),
    hints: [t("servo 라이브러리의 Servo(4).angle(90)이 서보를 90도로 돌립니다. 시작할 때 0도로 보내 둡니다."), t("버튼이 0이 되기를 기다렸다가 올리고, 3초 쉬고, 내립니다.")],
    circuit: "servo",
    code: `from machine import Pin\nfrom servo import Servo\nimport time\n\ngate = Servo(4)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\n${here}`,
    seconds: 12,
    script: [press(1500), press(7000)],
    needs: ["servo1"],
    checks: [
      { label: t("누르기 전에는 내려가 있다"), test: stands("servo1", 0, [1000, 1450]) },
      { label: t("누르면 올라간다"), test: stands("servo1", 90, [2200, 3000, 4300]) },
      { label: t("3초 뒤에 내려온다"), test: stands("servo1", 0, [5300, 6500]) },
      { label: t("다음에 눌러도 움직인다"), test: first(stands("servo1", 90, [7700, 9800]), stands("servo1", 0, [10800])) },
    ],
  },
  {
    id: "ch17-2",
    title: t("천천히 여는 문"),
    goal: t("서보를 0도에 두었다가, 시작하고 1초 뒤부터 3초에 걸쳐 고르게 180도까지 돌리세요. 한 번에 확 돌면 안 됩니다."),
    hints: [t("angle(180)을 한 번 호출하면 서보가 낼 수 있는 가장 빠른 속도로 돕니다. 1도씩 나누어 보냅니다."), t("180도를 3초에 가려면 1도에 3000 / 180, 약 17 ms입니다.")],
    circuit: "servo",
    code: `from servo import Servo\nimport time\n\ndoor = Servo(4)\ndoor.angle(0)\ntime.sleep(1)\ndoor.angle(180)\n`,
    seconds: 6,
    script: [],
    needs: ["servo1"],
    checks: [
      { label: t("0도에서 시작한다"), test: stands("servo1", 0, [900]) },
      { label: t("180도까지 돈다"), test: stands("servo1", 180, [5000, 5900]) },
      {
        label: t("한 번에 확 돌지 않는다"),
        test: (r) => {
          const at = range(1000, 5000, 100).find((ms) => Math.abs(turned(r, "servo1", ms, ms + 200)) > 25);
          return at === undefined ? null : t("{at}초부터 0.2초 동안 {n}도를 돌았습니다.", { at: s(at), n: deg(Math.abs(turned(r, "servo1", at, at + 200))) });
        },
      },
      {
        label: t("3초쯤 걸린다"),
        test: (r) => {
          const a = r.angles("servo1");
          const from = a.findIndex((x, i) => i > 90 && x > 40);
          const to = a.findIndex((x, i) => i > 90 && x > 140);
          // 100 of the 180 degrees.
          const time = (to - from) * r.raw.step * 1.8;
          return from >= 0 && to >= 0 && time > 2300 && time < 3800 ? null : to < 0 ? t("{n}도를 지나지 않았습니다.", { n: 140 }) : t("0도에서 180도까지 {n}초가 걸리는 빠르기입니다.", { n: s(time) });
        },
      },
    ],
  },
  {
    id: "ch17-3",
    title: t("바늘 계기판"),
    goal: t("GP26의 가변저항을 따라 GP4의 서보가 0도에서 180도까지 움직이게 하세요. 왼쪽 끝이 0도, 오른쪽 끝이 180도입니다."),
    hints: [t("ADC(26).read_u16()은 0~65535입니다. 180을 곱하고 65535로 나누면 각도가 됩니다."), t("20 ms마다 한 번이면 충분합니다. 서보도 그 간격으로 신호를 받습니다.")],
    circuit: "servo",
    code: `from machine import ADC\nfrom servo import Servo\nimport time\n\nneedle = Servo(4)\npot = ADC(26)\n\n${here}`,
    seconds: 8,
    script: [{ at: 10, set: ["pot26", "position", 0] }, { at: 2000, set: ["pot26", "position", 0.25] }, { at: 4000, set: ["pot26", "position", 1] }, { at: 6000, set: ["pot26", "position", 0.5] }],
    needs: ["servo1"],
    checks: [[0, 0, 1900], [25, 45, 3900], [100, 180, 5900], [50, 90, 7900]].map(([percent, want, at]) => ({ label: t("{n}%에서 {want}도이다", { n: percent, want }), test: stands("servo1", want, [at]) })),
  },
  // ------------------------------------------------------------------ 18
  {
    id: "ch18-1",
    title: t("앞으로, 멈춤, 뒤로"),
    goal: t("모터를 한쪽으로 2초 돌리고, 1초 멈추고, 반대쪽으로 2초 돌린 다음 멈춰 두세요. 라이브러리 없이 핀을 직접 다룹니다. PWMA는 GP6, AIN2는 GP7, AIN1은 GP8, STBY는 GP9입니다."),
    hints: [
      t("STBY가 HIGH여야 드라이버가 일합니다. AIN1과 AIN2 가운데 하나만 HIGH로 하면 그쪽으로 돌고, 바꾸면 반대로 돕니다."),
      t("빠르기는 PWMA의 듀티비입니다. 멈출 때는 AIN1과 AIN2를 모두 HIGH로 하면 브레이크가 걸려 바로 섭니다."),
    ],
    circuit: "gearmotor",
    code: `from machine import PWM, Pin\nimport time\n\npwm = PWM(Pin(6), freq=20_000, duty_u16=0)\nain2 = Pin(7, Pin.OUT, value=0)\nain1 = Pin(8, Pin.OUT, value=0)\nstby = Pin(9, Pin.OUT, value=0)\n\n${here}`,
    seconds: 8,
    script: [],
    needs: ["motor"],
    checks: [
      { label: t("2초 동안 돈다"), test: (r) => (Math.abs(turned(r, "motor", 500, 1800)) > 180 ? null : t("{from}~{to}초에 {n}도 돌았습니다.", { from: 0.5, to: 1.8, n: deg(turned(r, "motor", 500, 1800)) })) },
      { label: t("1초 동안 멈춘다"), test: (r) => (Math.abs(turned(r, "motor", 2600, 2900)) < 10 ? null : t("{from}~{to}초에 {n}도 돌았습니다.", { from: 2.6, to: 2.9, n: deg(turned(r, "motor", 2600, 2900)) })) },
      {
        label: t("반대쪽으로 돈다"),
        test: (r) => {
          const [a, b] = [turned(r, "motor", 500, 1800), turned(r, "motor", 3500, 4800)];
          return Math.abs(b) < 180 ? t("{from}~{to}초에 {n}도 돌았습니다.", { from: 3.5, to: 4.8, n: deg(b) }) : a * b < 0 ? null : t("두 번 다 같은 쪽으로 돌았습니다.");
        },
      },
      { label: t("끝에는 멈춰 있다"), test: (r) => (Math.abs(turned(r, "motor", 6500, 7900)) < 10 ? null : t("{from}~{to}초에 {n}도 돌았습니다.", { from: 6.5, to: 7.9, n: deg(turned(r, "motor", 6500, 7900)) })) },
    ],
  },
  {
    id: "ch18-2",
    title: t("딱 한 바퀴"),
    goal: t("엔코더를 보면서 모터 축을 한 바퀴(360도)만 돌리고 멈추세요. 10도까지는 어긋나도 됩니다. Encoder로 세면 한 바퀴가 2800카운트입니다."),
    hints: [
      t("빠르게 돌다가 멈추라고 하면 관성 때문에 더 돕니다. 시작 코드를 돌려 얼마나 지나치는지 먼저 확인해 보세요."),
      t("남은 카운트에 맞춰 속도를 줄입니다. 예를 들어 남은 것이 1400보다 많으면 0.6, 적으면 0.2로 돌리고, 다 오면 brake()로 멈춥니다."),
    ],
    circuit: "gearmotor",
    code: `from encoder import Encoder\nfrom motor import Motor\nimport time\n\nmotor = Motor(6, 8, 7, 9)      # PWMA, AIN1, AIN2, STBY\nenc = Encoder(18, 19)\n\nmotor.speed(1.0)\nwhile abs(enc.read()) < 2800:\n    pass\nmotor.brake()\ntime.sleep(0.5)\nprint(enc.read())\n`,
    seconds: 8,
    script: [],
    needs: ["motor"],
    checks: [
      {
        label: t("한 바퀴를 돌았다"),
        test: (r) => {
          const n = Math.abs(turned(r, "motor", 0, 7900));
          return Math.abs(n - 360) <= 10 ? null : t("돈 각도는 {n}도입니다.", { n: deg(n) });
        },
      },
      { label: t("멈춰 있다"), test: (r) => (Math.abs(turned(r, "motor", 7000, 7900)) < 2 && Math.abs(turned(r, "motor", 0, 7900)) > 90 ? null : t("멈춰 있지 않거나 거의 돌지 않았습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 19
  {
    id: "ch19-1",
    title: t("초침"),
    goal: t("28BYJ-48을 초침처럼 움직이세요. 1초마다 6도씩 톡 움직이고 다음 초까지 멈춰 있습니다. 10초에 60도를 가야 합니다."),
    hints: [
      t("stepper 라이브러리의 ULN2003Stepper는 한 바퀴가 4096스텝입니다. 6도는 4096 / 60, 약 68스텝입니다."),
      t("움직이는 시간까지 더해지면 조금씩 늦어집니다. 다음에 움직일 시각을 정해 두고 time.ticks_diff()로 남은 시간만큼만 기다리세요."),
    ],
    circuit: "stepper",
    code: `from stepper import ULN2003Stepper\nimport time\n\nhand = ULN2003Stepper((15, 14, 13, 12), max_speed=800, accel=4000)\n\nhand.move(1024)\nhand.run_to_end()\n`,
    seconds: 12,
    script: [],
    needs: ["stepper"],
    checks: [
      {
        label: t("한 번에 6도씩 움직이고 멈춘다"),
        test: (r) => {
          const all = moves(r, "stepper");
          if (all.length < 2) return t("움직인 횟수: {n}", { n: all.length });
          const bad = all.slice(0, -1).find((x) => Math.abs(Math.abs(x) - 6) > 1);
          return bad === undefined ? null : t("한 번에 {n}도 움직였습니다.", { n: Math.abs(bad).toFixed(1) });
        },
      },
      {
        label: t("10초에 60도를 간다"),
        test: (r) => {
          const n = Math.abs(turned(r, "stepper", 1500, 11500));
          return Math.abs(n - 60) <= 2.5 ? null : t("돈 각도는 {n}도입니다.", { n: n.toFixed(1) });
        },
      },
    ],
  },
  {
    id: "ch19-2",
    title: t("빠르게, 하지만 놓치지 않게"),
    goal: t("28BYJ-48을 한 바퀴 돌렸다가 제자리로 되돌리세요. 10초 안에 끝나야 합니다. 너무 빠르면 모터가 스텝을 놓쳐 따라오지 못합니다."),
    hints: [
      t("한 바퀴 왕복은 8192스텝이므로 1초에 820스텝보다 빨라야 합니다. 시작 코드는 1초에 500스텝입니다."),
      t("max_speed를 조금씩 올려 보면서 축이 정말 한 바퀴를 도는지 보세요. 프로그램이 센 스텝 수만 보면 놓친 것을 알 수 없습니다."),
    ],
    circuit: "stepper",
    code: `from stepper import ULN2003Stepper\nimport time\n\nmotor = ULN2003Stepper((15, 14, 13, 12), max_speed=500, accel=1500)\n\nmotor.move_to(4096)\nmotor.run_to_end()\nmotor.move_to(0)\nmotor.run_to_end()\nprint(time.ticks_ms())\n`,
    seconds: 11,
    script: [],
    needs: ["stepper"],
    checks: [
      {
        label: t("한 바퀴를 다 돈다"),
        test: (r) => {
          const a = r.angles("stepper");
          const far = Math.max(...a.map((x) => Math.abs(x - a[0])));
          return Math.abs(far - 360) < 4 ? null : t("가장 멀리 간 각도는 {n}도입니다.", { n: deg(far) });
        },
      },
      {
        label: t("10초 안에 제자리로 돌아온다"),
        test: (r) => {
          const a = r.angles("stepper");
          if (Math.max(...a.map((x) => Math.abs(x - a[0]))) < 180) return t("반 바퀴도 돌지 못했습니다.");
          const n = Math.abs(turned(r, "stepper", 0, 10000));
          return n < 3 ? null : t("10초에 제자리에서 {n}도 떨어져 있습니다.", { n: deg(n) });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 20
  {
    id: "ch20-1",
    title: t("혼자 도는 등대"),
    goal: t("PIO로 GP15의 LED를 0.1초 켜고 0.4초 끄기를 되풀이하게 하세요. 파이썬 프로그램이 끝나도 계속 깜빡여야 합니다."),
    hints: [
      t("상태 머신을 3200 Hz로 돌리면 0.1초가 320클럭, 0.4초가 1280클럭입니다. 2300 Hz보다 느리게는 돌릴 수 없습니다."),
      t("[31]을 붙인 명령은 32클럭을 씁니다. 긴 시간은 set(x, 9)로 횟수를 정하고 label(\"on\")과 jmp(x_dec, \"on\") [31]로 되풀이합니다. 10번이면 320클럭입니다. x는 31까지이니 더 길면 되풀이 안에 nop() [31]을 넣습니다."),
    ],
    circuit: "pio",
    code: `from machine import Pin\nimport rp2\n\n@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)\ndef beacon():\n    wrap_target()\n    set(pins, 1)    [31]\n    set(pins, 0)    [31]\n    wrap()\n\nsm = rp2.StateMachine(0, beacon, freq=3200, set_base=Pin(15))\nsm.active(1)\n`,
    seconds: 5,
    script: [],
    needs: ["led15"],
    checks: [
      {
        label: t("0.1초 켜진다"),
        test: (r) => {
          const p = whole(r, "led15").slice(1);
          if (p.length < 5) return r.pulses("led15").length ? t("깜빡인 횟수가 모자랍니다: {n}번", { n: p.length }) : never("led15");
          const bad = p.find((x) => Math.abs(long(x) - 100) > 20);
          return bad ? t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) }) : null;
        },
      },
      {
        label: t("0.5초마다 되풀이한다"),
        test: (r) => {
          const p = r.pulses("led15");
          if (p.length < 6) return t("깜빡인 횟수가 모자랍니다: {n}번", { n: p.length });
          const n = (p.at(-1)!.from - p[1].from) / (p.length - 2);
          return Math.abs(n - 500) < 15 ? null : t("{n}초마다 되풀이합니다.", { n: s(n) });
        },
      },
      { label: t("PIO를 쓴다"), test: uses(/StateMachine\(/, t("rp2.StateMachine이 보이지 않습니다.")) },
    ],
  },
  {
    id: "ch20-2",
    title: t("번갈아 켜지는 경광등"),
    goal: t("상태 머신 하나로 GP14와 GP15의 LED를 0.2초씩 번갈아 켜세요. 둘이 함께 켜지거나 함께 꺼지는 때가 없어야 합니다."),
    hints: [
      t("set 명령은 이어진 핀 여러 개를 한 번에 바꿉니다. set_init에 핀마다 하나씩 튜플로 적고 set_base는 Pin(14)로 합니다."),
      t("set(pins, 0b01)은 GP14만, set(pins, 0b10)은 GP15만 켭니다. 3200 Hz에서 0.2초는 640클럭이니 32클럭짜리 명령을 20번 되풀이합니다."),
    ],
    circuit: "pio",
    code: `from machine import Pin\nimport rp2\n\n@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)\ndef flash():\n    wrap_target()\n    set(pins, 1)    [31]\n    set(pins, 0)    [31]\n    wrap()\n\nsm = rp2.StateMachine(0, flash, freq=3200, set_base=Pin(14))\nsm.active(1)\n`,
    seconds: 5,
    script: [],
    needs: ["led14", "led15"],
    checks: [
      {
        label: t("늘 하나만 켜져 있다"),
        test: (r) => {
          const [a, b] = [r.brightness("led14"), r.brightness("led15")];
          // The change itself may fall into a step; two steps in a row are a gap.
          const wrong = a.map((x, i) => (x > 0.02) === (b[i] > 0.02));
          const at = wrong.findIndex((x, i) => i > 20 && x && wrong[i - 1]);
          return at < 0 ? null : a[at] > 0.02 ? t("{at}초에 둘이 함께 켜져 있습니다.", { at: s(at * r.raw.step) }) : t("{at}초에 둘 다 꺼져 있습니다.", { at: s(at * r.raw.step) });
        },
      },
      {
        label: t("0.2초씩 켜진다"),
        test: (r) => {
          for (const id of ["led14", "led15"]) {
            const p = whole(r, id).slice(1);
            if (p.length < 5) return p.length ? t("깜빡인 횟수가 모자랍니다: {n}번", { n: p.length }) : never(id);
            const bad = p.find((x) => Math.abs(long(x) - 200) > 25);
            if (bad) return t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) });
          }
          return null;
        },
      },
      {
        label: t("상태 머신 하나로 한다"),
        test: (r) => {
          const n = r.source.replace(/#.*/g, "").match(/StateMachine\(/g)?.length ?? 0;
          return n === 1 ? null : t("StateMachine을 {n}개 만들었습니다.", { n });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 21
  {
    id: "ch21-1",
    title: t("세 가지 일을 한꺼번에"),
    goal: t("asyncio 태스크로 세 가지 일을 함께 하세요. GP14의 LED는 0.3초마다 바뀌고, GP17의 버튼을 누르면 GP15의 LED가 1초 동안 켜지고, 1초마다 몇 초째인지 0, 1, 2처럼 출력합니다."),
    hints: [
      t("일마다 async def 함수를 하나씩 만들고, 그 안에서 while True:와 await asyncio.sleep_ms()를 씁니다."),
      t("main()에서 asyncio.create_task()로 태스크를 만들고 마지막 일은 await로 기다립니다. time.sleep()을 쓰면 다른 태스크도 멈춥니다."),
    ],
    circuit: "tasks",
    code: `from machine import Pin\nimport asyncio\n\ngreen = Pin(14, Pin.OUT)\nred = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n\nasync def blink():\n    while True:\n        green.toggle()\n        await asyncio.sleep_ms(300)\n\nasync def main():\n    await blink()\n\nasyncio.run(main())\n`,
    seconds: 7,
    script: [press(1500), press(4200)],
    needs: ["led14", "led15"],
    checks: [
      { label: t("초록 LED의 박자가 흔들리지 않는다"), test: steady("led14", 300) },
      { label: t("누르면 빨간 LED가 1초 켜진다"), test: first(during("led15", false, [[300, 1450]]), during("led15", true, [[1650, 2400], [4350, 5100]]), during("led15", false, [[2900, 4150], [5600, 7000]])) },
      {
        label: t("1초마다 숫자를 출력한다"),
        test: (r) => {
          const v = r.lines.filter((l) => /^\d+$/.test(l.text.trim()));
          if (v.length < 6) return t("숫자만 있는 줄이 {n}개입니다.", { n: v.length });
          if (v.some((l, i) => Number(l.text) !== Number(v[0].text) + i)) return t("숫자가 1씩 늘어나지 않습니다.");
          const bad = v.slice(1).map((l, i) => l.at - v[i].at).find((g) => Math.abs(g - 1000) > 60);
          return bad === undefined ? null : t("{n}초 만에 다음 숫자가 나왔습니다.", { n: s(bad) });
        },
      },
      { label: t("asyncio를 쓴다"), test: uses(/create_task|gather/, t("asyncio.create_task()나 asyncio.gather()가 보이지 않습니다.")) },
    ],
  },
  {
    id: "ch21-2",
    title: t("계산은 다른 코어에 맡기기"),
    goal: t("work()는 몇 초가 걸리는 계산입니다. 이것을 코어 1에 맡기고, 그동안에도 코어 0이 GP14의 LED를 0.2초마다 바꾸게 하세요. 계산이 끝나면 결과를 한 번 출력합니다. work()의 내용은 고치지 않습니다."),
    hints: [
      t("_thread.start_new_thread(함수, ())가 함수를 코어 1에서 돌립니다. 함수가 돌려준 값은 받을 수 없으니 전역 변수에 넣어 둡니다."),
      t("코어 0은 LED를 바꾸면서 결과가 None이 아닌지 봅니다. 한 번 출력한 뒤에는 다시 출력하지 않게 합니다."),
    ],
    circuit: "tasks",
    code: `from machine import Pin\nimport _thread\nimport time\n\nled = Pin(14, Pin.OUT)\n\ndef work():\n    total = 0\n    for i in range(2_000_000):\n        total += i % 7\n    return total\n\nprint(work())\nwhile True:\n    led.toggle()\n    time.sleep(0.2)\n`,
    seconds: 7,
    script: [],
    needs: ["led14"],
    checks: [
      {
        label: t("처음부터 끝까지 깜빡인다"),
        test: (r) => {
          const p = r.pulses("led14");
          if (!p.length) return never("led14");
          if (p[0].from > 700) return t("LED가 {at}초가 되어서야 처음 켜졌습니다.", { at: s(p[0].from) });
          const uneven = steady("led14", 200)(r);
          if (uneven) return uneven;
          return p.at(-1)!.to > r.length - 700 ? null : t("{at}초에 깜빡임이 멈췄습니다.", { at: s(p.at(-1)!.to) });
        },
      },
      {
        label: t("계산 결과를 한 번 출력한다"),
        test: (r) => {
          const n = r.numbers().filter((x) => x === WORK).length;
          return n === 1 ? null : n ? t("결과를 {n}번 출력했습니다.", { n }) : t("맞는 결과 {n|이/가} 출력되지 않았습니다.", { n: WORK });
        },
      },
      { label: t("코어 1을 쓴다"), test: uses(/start_new_thread\(/, t("_thread.start_new_thread()가 보이지 않습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 22
  {
    id: "ch22-1",
    title: t("자다 깨서 깜빡이는 표시등"),
    goal: t("GP15의 LED를 2초에 한 번, 0.05초 동안만 켜세요. LED가 꺼져 있는 동안에는 lightsleep으로 보드를 재워 전기를 아낍니다."),
    hints: [t("machine.lightsleep(ms)는 정한 시간만큼 잤다가 다음 줄부터 이어 갑니다."), t("켜는 시간 50 ms는 time.sleep_ms()로 기다리고, 남은 1950 ms를 잡니다.")],
    circuit: "button",
    code: `from machine import Pin, lightsleep\nimport time\n\nled = Pin(15, Pin.OUT)\n\nwhile True:\n    led.toggle()\n    time.sleep(1)\n`,
    seconds: 11,
    script: [],
    needs: ["led15"],
    checks: [
      {
        label: t("0.05초만 켜진다"),
        test: (r) => {
          const p = whole(r, "led15");
          const bad = p.find((x) => long(x) > 80);
          return !p.length ? never("led15") : bad ? t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) }) : null;
        },
      },
      {
        label: t("2초마다 켜진다"),
        test: (r) => {
          const p = r.pulses("led15");
          if (p.length < 4) return t("깜빡인 횟수가 모자랍니다: {n}번", { n: p.length });
          const bad = p.slice(1).map((x, i) => x.from - p[i].from).find((g) => Math.abs(g - 2000) > 100);
          return bad === undefined ? null : t("{n}초마다 되풀이합니다.", { n: s(bad) });
        },
      },
      { label: t("꺼진 동안 lightsleep으로 잔다"), test: uses(/lightsleep\(\s*[\w(]/, t("lightsleep()을 호출하는 곳이 보이지 않습니다.")) },
    ],
  },
  {
    id: "ch22-2",
    title: t("깨어난 횟수만큼 깜빡이기"),
    goal: t("깨어나면 지금까지 켜진 횟수만큼 GP15의 LED를 깜빡이고 deepsleep으로 2초 동안 자게 하세요. 처음에는 한 번, 다음에는 두 번, 그다음에는 세 번입니다. 0.1초 켜고 0.2초 끕니다."),
    hints: [
      t("deepsleep에서 깨어나면 프로그램이 처음부터 다시 시작하고 변수도 모두 사라집니다. 파일에 적어 두면 남습니다."),
      t("처음에는 파일이 없으니 except OSError에서 0으로 시작합니다. 1을 더해 저장한 다음 그 수만큼 깜빡입니다."),
    ],
    circuit: "button",
    code: `from machine import Pin, deepsleep\nimport time\n\nled = Pin(15, Pin.OUT)\nn = 1\n\nfor _ in range(n):\n    led.on()\n    time.sleep(0.1)\n    led.off()\n    time.sleep(0.2)\n`,
    seconds: 12,
    script: [],
    needs: ["led15"],
    checks: [
      {
        label: t("deepsleep으로 2초씩 잔다"),
        test: (r) => {
          const { starts } = r.raw;
          if (starts.length < 3) return t("보드가 켜진 횟수: {n}", { n: starts.length });
          const p = r.pulses("led15");
          const gap = starts.slice(1, 3).map((at) => at - (p.filter((x) => x.to <= at).at(-1)?.to ?? 0)).find((g) => g < 1950 || g > 2600);
          return gap === undefined ? null : t("LED가 꺼지고 {n}초 만에 다시 켜졌습니다.", { n: s(gap) });
        },
      },
      {
        label: t("켜진 횟수만큼 깜빡인다"),
        test: (r) => {
          const { starts } = r.raw;
          const n = starts.slice(0, 3).map((at, i) => r.pulses("led15").filter((p) => p.from >= at && p.from < (starts[i + 1] ?? Infinity)).length);
          return n.join() === "1,2,3" ? null : t("켜질 때마다 깜빡인 횟수: {list}", { list: n.join(", ") });
        },
      },
    ],
  },
];
