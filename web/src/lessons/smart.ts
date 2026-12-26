// Chapters 29 to 39, 49 and 50: small models, gestures, tools for an agent,
// structure, speed, faults and brushless motors.
import { t } from "../i18n";
import { during, first, here, press, printed, printedAt, s, type, typed, uses, type Lesson } from "./common";
import type { Rec } from "./record";

type Asked = [at: number, line: string, want: string | number][];

const IMU = `from machine import Pin, I2C\nimport math\nimport time\nfrom mpu6050 import MPU6050\n\ni2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)\nimu = MPU6050(i2c)\n\n`;
const button = `button = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n`;
const tilt = (at: number, roll: number) => ({ at, set: ["imu", "roll", roll] as [string, string, number] });
const shake = (at: number, axis: string, size: number, hz: number, ms: number) => ({ at, wave: ["imu", axis, size, hz] as [string, string, number, number], for: ms });

/** The words said, in order; `list` is all that may be said. */
const said = (words: string[], want: [at: number, word: string][], late: number) => (r: Rec) => {
  const got = r.lines.flatMap((l) => { const w = words.find((x) => l.text.includes(x)); return w ? [{ at: l.at, w }] : []; });
  const list = got.slice(0, 8).map((x) => x.w).join(", ") || t("없음");
  if (got.map((x) => x.w).join() !== want.map((x) => x[1]).join()) return t("{want|이/가} 나와야 하는데 나온 것: {list}", { want: want.map((x) => x[1]).join(", "), list });
  const bad = got.findIndex((x, i) => x.at < want[i][0] || x.at > want[i][0] + late);
  return bad < 0 ? null : t("{word|이/가} {at}초에 나왔습니다.", { word: got[bad].w, at: s(got[bad].at) });
};

const NEAR: Asked = [[1000, "0.01 5", t("정지")], [2500, "0.28 70", t("걷기")], [4000, "0.95 130", t("뛰기")], [5500, "0.5 20", t("걷기")]];
const SIZES: Asked = [[1000, "2 2 1", 9], [2500, "16 8 4", 172], [4000, "38 16 5", 709]];
const XOR: Asked = [[1000, "0 0", 0], [2000, "0 1", 1], [3000, "1 0", 1], [4000, "1 1", 0]];
const SCORES: Asked = [[1000, "1.0", t("정상")], [1800, "9.0", t("정상")], [2600, "1.2", t("정상")], [3400, "8.0", t("정상")], [4200, "7.5", t("이상")], [5000, "1.1", t("이상")], [5800, "0.9", t("정상")]];
const ALARM: Asked = [[1000, "29", t("정상")], [2000, "31", t("경보")], [3000, "29", t("경보")], [4000, "27", t("정상")], [5000, "29", t("정상")]];
const MIDDLE: Asked = [[1000, "7", 7], [2000, "5 1 9", 5], [3000, "4 8 6 2", 5]];
const SQUARES = 6666670000;
/** 128 places hold n, 128 hold 50, for n below 100. */
const FRAMES = 128 * (4950 + 5000);

/** The answers of a tool server: the status, and what the JSON must satisfy. */
const answers = (at: number, want: number[], good?: (body: unknown) => boolean, say = "") => (r: Rec) => {
  const a = r.answer(at);
  if (a?.status == null) return t("{at}초에 휴대폰이 연 {path}에 답이 없었습니다.", { at: s(at), path: a?.path ?? "/" });
  if (!want.includes(a.status)) return t("{at}초의 {path}에는 상태 코드 {want|이/가} 와야 하는데 {n|이/가} 왔습니다.", { at: s(at), path: a.path, want: want[0], n: a.status });
  if (!good) return null;
  try {
    if (good(JSON.parse(a.body))) return null;
  } catch {
    // Not JSON: told below.
  }
  return `${say} ${t("온 답: {got}", { got: a.body.slice(0, 80) })}`;
};

const POST = (at: number, path: string, body: unknown, token?: string) => ({ at, web: path, method: "POST", body: JSON.stringify(body), ...(token && { token }) });
const TOKEN = "change-this-token";
const DESK = (names: string, imports: string) => `import asyncio\nfrom machine import Pin\n${imports}import wifi\nfrom microweb import MicroWeb\nfrom secrets import ${names}\n\napp = MicroWeb()\n`;
const SERVE = `\nasync def main():\n    wifi.connect(SSID, PASSWORD)\n    await app.serve(port=80)\n    while True:\n        await asyncio.sleep(10)\n\nasyncio.run(main())\n`;

const stands = (id: string, want: number, times: number[]) => (r: Rec) => {
  const bad = times.find((ms) => Math.abs(r.angle(id, ms) - want) > 12);
  return bad === undefined ? null : t("{at}초에 {want}도여야 하는데 {n}도입니다.", { at: s(bad), want, n: Math.round(r.angle(id, bad)) });
};

/** Speed of a motor in a stretch of time: between two values (rpm). */
const speed = (id: string, from: number, to: number, low: number, high: number) => (r: Rec) => {
  const n = Math.round(r.rpm(id, from, to));
  return n >= low && n <= high ? null : t("{from}~{to}초의 회전수는 {n} rpm입니다.", { from: s(from), to: s(to), n });
};

export const SMART: Lesson[] = [
  // ------------------------------------------------------------------ 29
  {
    id: "ch29-1",
    title: t("가장 가까운 중심 찾기"),
    goal: t("흔들림(g)과 회전(°/s)을 한 줄에 넣으면 정지, 걷기, 뛰기 가운데 중심이 가장 가까운 것을 출력하세요. 두 값은 크기가 많이 달라서, 거리를 재기 전에 각각 SCALE로 나눠야 합니다."),
    hints: [t("거리는 (차이 / SCALE)을 제곱해 더한 값으로 견주면 됩니다. 제곱근은 구하지 않아도 순서가 같습니다."), t("min(CENTERS, key=함수)는 함수의 값이 가장 작은 이름을 돌려줍니다.")],
    circuit: "bare",
    code: `CENTERS = {"${t("정지")}": (0.02, 2), "${t("걷기")}": (0.30, 60), "${t("뛰기")}": (1.10, 220)}\nSCALE = (1.10, 220)\n\ndef classify(x):\n    return "${t("정지")}"\n\nwhile True:\n    x = [float(v) for v in input().split()]\n    print(classify(x))\n`,
    seconds: 7,
    script: type(NEAR),
    checks: [
      { label: t("중심에 가까운 값을 가려낸다"), test: typed(NEAR.slice(0, 2)) },
      { label: t("두 값을 고르게 견준다"), test: typed(NEAR.slice(2)) },
    ],
  },
  {
    id: "ch29-2",
    title: t("신경망에 숫자가 몇 개 있을까"),
    goal: t("층의 크기를 16 8 4처럼 넣으면 신경망에 저장할 숫자(가중치와 편향)가 모두 몇 개인지 출력하세요. 16 8 4는 입력 16개, 은닉층 뉴런 8개, 출력 4개입니다."),
    hints: [t("뉴런 하나는 앞 층의 크기만큼 가중치가 있고 편향이 하나 더 있습니다."), t("16에서 8로 가는 층은 16 × 8 + 8 = 136개입니다. 이웃한 두 층마다 이렇게 구해 더합니다.")],
    circuit: "bare",
    code: `def count(sizes):\n    return 0\n\nwhile True:\n    sizes = [int(v) for v in input().split()]\n    print(count(sizes))\n`,
    seconds: 6,
    script: type(SIZES),
    checks: [
      { label: t("작은 신경망의 수가 맞다"), test: typed(SIZES.slice(0, 1)) },
      { label: t("다른 크기에서도 맞다"), test: typed(SIZES.slice(1)) },
    ],
  },
  // ------------------------------------------------------------------ 30
  {
    id: "ch30-1",
    title: t("가속도로 만든 기울기계"),
    goal: t("보드가 X축을 중심으로 몇 도 기울었는지 0.5초마다 출력하세요. 평평하면 0이고 한쪽으로 기울이면 +, 반대쪽으로 기울이면 -입니다."),
    hints: [t("가만히 있을 때 가속도는 중력입니다. 평평하면 az가 1 g이고, 기울일수록 ay가 커집니다."), t("math.atan2(ay, az)가 각도를 라디안으로 돌려줍니다. math.degrees()로 도로 바꿉니다.")],
    circuit: "imu",
    code: `${IMU}while True:\n    ax, ay, az, gx, gy, gz = imu.read()\n    print(round(ay, 2))\n    time.sleep(0.5)\n`,
    seconds: 8,
    script: [tilt(50, 0), tilt(2000, 30), tilt(5000, -60)],
    checks: [
      { label: t("평평하면 0도다"), test: printed(0, 700, 2000, 4) },
      { label: t("기울인 각도가 나온다"), test: printedAt([[30, 2600, 5000], [-60, 5600, 8000]], 4) },
    ],
  },
  {
    id: "ch30-2",
    title: t("자이로로 돌린 각도 재기"),
    goal: t("보드를 Z축으로 돌린 각도를 0.5초마다 출력하세요. 자이로는 각도가 아니라 1초에 몇 도씩 도는지를 알려 줍니다. 켜고 2초 동안은 보드를 가만히 둡니다."),
    hints: [
      t("짧은 시간마다 gz × 지난 시간(초)을 더해 갑니다. 지난 시간은 time.ticks_diff()로 직접 측정합니다."),
      t("0.01초마다 읽고 출력은 0.5초마다 합니다. 처음에 imu.calibrate()를 호출하면 가만히 있어도 각도가 흘러가는 것이 줄어듭니다."),
    ],
    circuit: "imu",
    code: `${IMU}while True:\n    ax, ay, az, gx, gy, gz = imu.read()\n    print(round(gz, 1))\n    time.sleep(0.5)\n`,
    seconds: 10,
    script: [{ at: 3000, set: ["imu", "gz", 90] }, { at: 4000, set: ["imu", "gz", 0] }, { at: 6000, set: ["imu", "gz", -30] }, { at: 7000, set: ["imu", "gz", 0] }],
    checks: [
      { label: t("돌린 만큼 나온다"), test: printed(90, 4600, 6000, 6) },
      { label: t("되돌리면 줄어든다"), test: printed(60, 7600, 10_000, 7) },
    ],
  },
  // ------------------------------------------------------------------ 31
  {
    id: "ch31-1",
    title: t("떨림만 지우기"),
    goal: t("X축 가속도를 0.1초마다 출력합니다. 손이 1초에 8번 떨어도 값이 0.12 g 넘게 흔들리지 않게 하고, 보드를 정말로 기울이면 1초 안에 새 값을 따라가게 하세요."),
    hints: [t("0.01초마다 읽어 최근 값들의 평균을 냅니다. 떨림 한 번(0.125초)보다 넉넉히 긴 0.25초쯤을 평균하면 떨림이 거의 사라집니다."), t("filters의 MovingAverage(n)이나 iir의 lowpass(차단 주파수, 샘플링 주파수)를 써도 됩니다. 너무 긴 평균은 새 값을 늦게 따라갑니다.")],
    circuit: "imu",
    code: `${IMU}while True:\n    print(round(imu.read()[0], 2))\n    time.sleep(0.1)\n`,
    seconds: 9,
    script: [shake(2000, "ax", 0.5, 8, 6000), { at: 5000, set: ["imu", "pitch", -30] }],
    checks: [
      { label: t("떨림이 보이지 않는다"), test: printed(0, 1000, 5000, 0.12) },
      { label: t("기울이면 1초 안에 따라간다"), test: printed(0.5, 6000, 9000, 0.14) },
    ],
  },
  {
    id: "ch31-2",
    title: t("1초에 몇 번 흔들렸을까"),
    goal: t("보드를 X축으로 흔드는 빠르기를 1초에 한 번, 1초에 몇 번인지(Hz)로 출력하세요. 가만히 두면 0입니다."),
    hints: [
      t("한 번 흔들 때마다 가속도가 0을 아래에서 위로 한 번 지납니다. 최근 1~2초 동안 지난 횟수를 세면 됩니다."),
      t("가만히 있어도 잡음이 0을 자주 지납니다. -0.1 아래로 내려갔다가 +0.1 위로 올라왔을 때만 한 번으로 칩니다."),
    ],
    circuit: "imu",
    code: `${IMU}count = 0\nstart = time.ticks_ms()\nwhile True:\n    ax = imu.read()[0]\n    if time.ticks_diff(time.ticks_ms(), start) >= 1000:\n        start = time.ticks_add(start, 1000)\n        print(count)\n        count = 0\n    time.sleep_ms(10)\n`,
    seconds: 15,
    script: [shake(1000, "ax", 0.6, 2, 5000), shake(7000, "ax", 0.6, 5, 4500)],
    checks: [
      { label: t("천천히 흔들면 2 Hz다"), test: printed(2, 3400, 6000, 1) },
      { label: t("빨리 흔들면 5 Hz다"), test: printed(5, 9400, 11_500, 1) },
      { label: t("가만히 두면 0이다"), test: printed(0, 13_900, 15_000, 0.3) },
    ],
  },
  // ------------------------------------------------------------------ 32
  {
    id: "ch32-1",
    title: t("한 번 흔들면 한 번만"),
    goal: t("보드를 X축으로 휙휙 흔들 때마다 지금까지 흔든 횟수를 1, 2, 3처럼 한 번씩 출력하세요. 한 번 흔들면 0.8초쯤 이어지며 가속도가 여러 번 오르내립니다. 그래도 한 번으로 칩니다."),
    hints: [t("흔들기 시작하면 1 늘리고, 조용해질 때까지는 다시 세지 않습니다."), t("마지막으로 크게 움직인 시각을 적어 두고, 그때부터 0.4초가 지나면 끝난 것으로 봅니다.")],
    circuit: "gesture",
    code: `${IMU}count = 0\nwhile True:\n    if abs(imu.read()[0]) > 0.5:\n        count += 1\n        print(count)\n    time.sleep_ms(10)\n`,
    seconds: 10,
    script: [1000, 4000, 7000].map((at) => shake(at, "ax", 1.2, 4, 800)),
    checks: [
      { label: t("흔들 때마다 한 번 센다"), test: (r) => { const v = r.numbers(); return v.join() === "1,2,3" ? null : t("나온 숫자: {list}", { list: `${v.slice(0, 8).join(", ")}${v.length > 8 ? " …" : ""}` || t("없음") }); } },
      { label: t("흔든 뒤 1.5초 안에 나온다"), test: (r) => { const bad = [1000, 4000, 7000].find((at) => !r.numbers(at, at + 2300).length); return bad === undefined ? null : t("{at}초에 흔들었는데 2.3초 안에 나온 숫자가 없습니다.", { at: s(bad) }); } },
    ],
  },
  {
    id: "ch32-2",
    title: t("좌우일까, 상하일까"),
    goal: t("보드를 흔들면 X축으로 흔들었는지 Z축으로 흔들었는지 가려 '좌우'나 '상하'를 한 번 출력하세요. 흔들기는 1초쯤 이어집니다."),
    hints: [t("Z축에는 늘 중력 1 g이 있습니다. 평균을 뺀 다음 크기를 견주어야 합니다."), t("0.5초 동안 ax와 az를 모아 각각 최대에서 최소를 뺀 값을 견줍니다. 둘 다 작으면 흔들지 않은 것입니다. 출력한 다음에는 조용해질 때까지 기다립니다.")],
    circuit: "gesture",
    code: `${IMU}while True:\n    ax, ay, az, gx, gy, gz = imu.read()\n    if abs(ax) > abs(az):\n        print("${t("좌우")}")\n    else:\n        print("${t("상하")}")\n    time.sleep(0.5)\n`,
    seconds: 11,
    script: [shake(1000, "ax", 0.8, 3, 1000), shake(4000, "az", 0.8, 3, 1000), shake(7000, "ax", 0.8, 3, 1000)],
    checks: [
      { label: t("흔든 쪽을 한 번씩 맞힌다"), test: said([t("좌우"), t("상하")], [[1000, t("좌우")], [4000, t("상하")], [7000, t("좌우")]], 2500) },
      { label: t("센서를 읽는다"), test: uses(/imu\.read/, t("imu.read()가 보이지 않습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 33
  {
    id: "ch33-1",
    title: t("뉴런 셋으로 XOR 풀기"),
    goal: t("0이나 1을 두 개 넣으면 서로 다를 때만 1이 나오게, 뉴런 세 개의 가중치와 편향을 손으로 정하세요. neuron()과 network()는 고치지 않습니다."),
    hints: [t("은닉층의 한 뉴런은 '하나라도 1이면'(OR), 다른 뉴런은 '둘 다 1이면'(AND)을 맡깁니다. OR은 가중치 (1, 1)에 편향 -0.5입니다."), t("출력 뉴런은 OR이 1이고 AND가 0일 때만 켜지게 합니다. AND 쪽 가중치를 음수로 둡니다.")],
    circuit: "bare",
    code: `# ${t("(가중치 두 개), 편향")}\nH1 = (0, 0), 0\nH2 = (0, 0), 0\nOUT = (0, 0), 0\n\ndef neuron(x, layer):\n    (w0, w1), b = layer\n    return 1 if w0 * x[0] + w1 * x[1] + b > 0 else 0\n\ndef network(x):\n    return neuron((neuron(x, H1), neuron(x, H2)), OUT)\n\nwhile True:\n    a, b = input().split()\n    print(network((int(a), int(b))))\n`,
    seconds: 5,
    script: type(XOR),
    checks: [
      { label: t("서로 다르면 1이다"), test: typed(XOR.slice(1, 3)) },
      { label: t("서로 같으면 0이다"), test: typed([XOR[0], XOR[3]]) },
    ],
  },
  {
    id: "ch33-2",
    title: t("힘을 주면 알아채기"),
    goal: t("GP26의 근전도 센서로 팔에 힘을 주는 때를 알아내세요. 힘을 주기 시작하면 '힘', 빼면 '쉼'을 한 번씩만 출력합니다."),
    hints: [t("근전도는 가운데값의 위아래로 빠르게 흔들립니다. 한 번 읽은 값으로는 알 수 없고, 0.1초 동안 100번 읽어 평균에서 얼마나 벗어나는지(표준편차)를 봅니다."), t("쉴 때는 10쯤이고 힘을 주면 수백입니다. 켜는 기준과 끄는 기준을 다르게 두면 깜빡거리지 않습니다.")],
    circuit: "muscles",
    code: `from machine import ADC\nimport time\n\nemg = ADC(26)\n\nwhile True:\n    v = emg.read_u16() >> 4\n    print("${t("힘")}" if v > 2100 else "${t("쉼")}")\n    time.sleep_ms(100)\n`,
    seconds: 9,
    script: [{ at: 2000, set: ["emg26", "force", 60] }, { at: 4000, set: ["emg26", "force", 0] }, { at: 6000, set: ["emg26", "force", 40] }, { at: 7000, set: ["emg26", "force", 0] }],
    needs: ["emg26"],
    checks: [
      { label: t("바뀔 때 한 번씩 나온다"), test: said([t("힘"), t("쉼")], [[2000, t("힘")], [4000, t("쉼")], [6000, t("힘")], [7000, t("쉼")]], 700) },
      { label: t("센서를 읽는다"), test: uses(/read_u16/, t("read_u16()이 보이지 않습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 34
  {
    id: "ch34-1",
    title: t("평소보다 심하게 떨면"),
    goal: t("기계에 붙인 센서가 처음 5초 동안 Z축의 떨림을 측정해 평소 크기로 배우게 하세요. 그 뒤로 떨림이 평소의 두 배를 넘는 동안 GP15의 LED를 켭니다. 떨림이 얼마나 될지는 기계마다 달라 미리 알 수 없습니다."),
    hints: [t("0.5초 동안 az를 모아 평균을 빼고 표준편차를 구하면 떨림의 크기입니다."), t("처음 5초에 구한 값들의 평균을 normal에 넣어 둡니다. 그다음부터는 새로 구한 값이 normal * 2보다 큰지 봅니다.")],
    circuit: "imu",
    code: `${IMU}led = Pin(15, Pin.OUT)\n\ndef shaking():\n    """${t("0.5초 동안 측정한 떨림의 크기")}"""\n    time.sleep(0.5)\n    return 0\n\nnormal = 0.02\nwhile True:\n    led.value(shaking() > normal * 2)\n`,
    seconds: 17,
    script: [shake(50, "az", 0.08, 10, 7950), shake(8010, "az", 0.3, 10, 3990), shake(12_010, "az", 0.08, 10, 4900)],
    needs: ["led15"],
    checks: [
      { label: t("평소에는 꺼져 있다"), test: during("led15", false, [[0, 7900], [13_500, 16_800]]) },
      { label: t("심하게 떨면 켜진다"), test: during("led15", true, [[9500, 11_900]]) },
    ],
  },
  {
    id: "ch34-2",
    title: t("한 번 튄 값에 속지 않기"),
    goal: t("이상 점수를 한 줄에 하나씩 받습니다. 최근 다섯 개 가운데 세 개 이상이 3.0을 넘을 때만 '이상'을, 아니면 '정상'을 출력하세요."),
    hints: [t("점수가 3.0을 넘었는지를 True나 False로 리스트에 넣고, 다섯 개가 넘으면 앞에서부터 버립니다."), t("sum()은 True를 1로 셉니다. sum(recent) >= 3이면 됩니다.")],
    circuit: "bare",
    code: `LIMIT = 3.0\n\nwhile True:\n    score = float(input())\n    print("${t("이상")}" if score > LIMIT else "${t("정상")}")\n`,
    seconds: 7,
    script: type(SCORES),
    checks: [
      { label: t("한두 번 튀는 것은 넘긴다"), test: typed(SCORES.slice(0, 4)) },
      { label: t("세 번이면 알린다"), test: typed(SCORES.slice(4, 6)) },
      { label: t("오래된 점수는 잊는다"), test: typed(SCORES.slice(6)) },
    ],
  },
  // ------------------------------------------------------------------ 35
  {
    id: "ch35-1",
    title: t("버튼으로 자세 가르치기"),
    goal: t("버튼을 누르면 지금 기울기를 새 자세로 외우게 하세요. 첫 번째로 외운 자세가 1번, 다음이 2번입니다. 외운 자세가 있으면 지금 기울기와 가장 가까운 자세의 번호를 0.5초마다 출력합니다."),
    hints: [t("누를 때마다 poses 리스트에 tilt()의 값을 넣습니다. 규칙을 고치지 않고 예시를 더해 배우는 방법입니다."), t("각 자세와의 차이 abs(p - now)가 가장 작은 번호를 찾습니다. 리스트는 0번부터라서 출력할 때 1을 더합니다.")],
    circuit: "learning",
    code: `${IMU}${button}poses = []\n\ndef tilt():\n    ax, ay, az, gx, gy, gz = imu.read()\n    return math.degrees(math.atan2(ay, az))\n\nwhile True:\n    print(round(tilt()))\n    time.sleep(0.5)\n`,
    seconds: 13,
    script: [tilt(50, 0), press(1500, 700), tilt(2700, 50), press(3500, 700), tilt(4700, -40), press(5500, 700), tilt(6700, 42), tilt(8700, -28), tilt(10_700, 8)],
    checks: [
      { label: t("두 번째 자세를 알아본다"), test: printed(2, 7300, 8700, 0.1) },
      { label: t("세 번째 자세를 알아본다"), test: printed(3, 9300, 10_700, 0.1) },
      { label: t("첫 번째 자세를 알아본다"), test: printed(1, 11_300, 13_000, 0.1) },
    ],
  },
  {
    id: "ch35-2",
    title: t("영점 외우기"),
    goal: t("비스듬한 곳에 단 기울기계입니다. 버튼을 누르면 지금 기울기를 영점으로 외우고, 그때부터 영점에서 얼마나 기울었는지를 0.5초마다 출력하세요. 배운 영점은 전원을 껐다 켜도 남아 있어야 합니다."),
    hints: [t("출력할 값은 tilt() - zero입니다."), t("버튼을 누르면 zero를 파일에 적습니다. 켜질 때 파일을 읽고, 파일이 없으면(OSError) 0에서 시작합니다. safefile의 save_json()과 load_json()을 써도 됩니다.")],
    circuit: "learning",
    code: `${IMU}${button}zero = 0\n\ndef tilt():\n    ax, ay, az, gx, gy, gz = imu.read()\n    return math.degrees(math.atan2(ay, az))\n\nwhile True:\n    print(round(tilt() - zero, 1))\n    time.sleep(0.5)\n`,
    seconds: 11,
    script: [tilt(50, 20), press(1500, 700), tilt(3500, 50), { at: 5500, restart: 500 }, tilt(8500, 20)],
    checks: [
      { label: t("누르면 그 기울기가 0이다"), test: printed(0, 2300, 3500, 4) },
      { label: t("영점에서 측정한 각도가 나온다"), test: printed(30, 4100, 5500, 4) },
      { label: t("전원을 껐다 켜도 남는다"), test: printedAt([[30, 6200, 8500], [0, 9100, 11_000]], 4) },
    ],
  },
  // ------------------------------------------------------------------ 36
  {
    id: "ch36-1",
    title: t("스스로 설명하는 도구"),
    goal: t("AI 에이전트가 쓸 도구 서버를 만드세요. GET /tools는 도구 목록을 [{\"name\": \"light\", \"description\": \"…\"}]처럼 알려 줍니다. POST /call로 {\"name\": \"light\", \"args\": {\"on\": true}}가 오면 GP15의 LED를 켜고 끕니다. 모르는 도구를 호출하면 {\"error\": \"…\"}로 답합니다."),
    hints: [
      t("에이전트는 설명만 보고 도구를 고릅니다. 무엇을 하고 어떤 인자를 받는지 한 문장으로 적습니다."),
      t("req.json()이 온 JSON을 사전으로 바꿔 줍니다. 이름이 light가 아니면 오류를 담은 사전을 돌려줍니다. 에이전트는 그 글을 읽고 고쳐서 다시 호출합니다."),
    ],
    circuit: "desk",
    code: `${DESK("SSID, PASSWORD", "")}led = Pin(15, Pin.OUT)\n\n@app.route("GET", "/tools")\ndef list_tools(req):\n    return []\n\n@app.route("POST", "/call")\ndef call(req):\n    body = req.json()\n    print(body)\n    return {"ok": True}\n${SERVE}`,
    secrets: true,
    seconds: 12,
    script: [{ at: 4000, web: "/tools" }, POST(5000, "/call", { name: "light", args: { on: true } }), POST(7000, "/call", { name: "fly", args: {} }), POST(9000, "/call", { name: "light", args: { on: false } })],
    needs: ["led15"],
    checks: [
      { label: t("도구를 이름과 설명으로 알려 준다"), test: answers(4000, [200], (b) => Array.isArray(b) && b.some((x) => x.name === "light" && typeof x.description === "string" && x.description.length >= 5), t("light의 name과 description이 있는 목록이 와야 합니다.")) },
      { label: t("호출하면 LED가 켜지고 꺼진다"), test: first(answers(5000, [200]), during("led15", true, [[5500, 6900]]), answers(9000, [200]), during("led15", false, [[0, 4900], [9500, 11_900]])) },
      { label: t("모르는 도구는 오류로 답한다"), test: first(answers(7000, [200, 400, 404], (b) => !!(b as { error?: string }).error, t("error가 있는 답이 와야 합니다.")), during("led15", true, [[7500, 8900]])) },
    ],
  },
  {
    id: "ch36-2",
    title: t("AI가 잘못 호출해도 안전하게"),
    goal: t("POST /angle로 {\"deg\": 120}이 오면 GP4의 서보를 그 각도로 돌립니다. 헤더 X-Token이 TOOL_TOKEN과 다르면 401로, deg가 0부터 180까지의 숫자가 아니면 400으로 답하고 서보는 움직이지 않게 하세요."),
    hints: [
      t("req.headers.get(\"x-token\")으로 토큰을 읽습니다. 헤더 이름은 소문자로 바뀌어 있습니다."),
      t("isinstance(deg, (int, float))로 숫자인지 먼저 보고 범위를 봅니다. 순서가 바뀌면 글자와 숫자를 견주다 오류가 납니다."),
    ],
    circuit: "desk",
    code: `${DESK("SSID, PASSWORD, TOOL_TOKEN", "from servo import Servo\n")}servo = Servo(4)\nservo.angle(90)\n\n@app.route("POST", "/angle")\ndef angle(req):\n    deg = req.json()["deg"]\n    servo.angle(deg)\n    return {"deg": deg}\n${SERVE}`,
    secrets: true,
    seconds: 14,
    script: [POST(4000, "/angle", { deg: 120 }, TOKEN), POST(6000, "/angle", { deg: 500 }, TOKEN), POST(8000, "/angle", { deg: 30 }), POST(10_000, "/angle", { deg: "abc" }, TOKEN), POST(12_000, "/angle", { deg: 45 }, TOKEN)],
    needs: ["servo1"],
    checks: [
      { label: t("맞게 호출하면 움직인다"), test: first(answers(4000, [200]), stands("servo1", 120, [5500]), answers(12_000, [200]), stands("servo1", 45, [13_800])) },
      { label: t("이상한 각도는 400으로 막는다"), test: first(answers(6000, [400]), stands("servo1", 120, [7500]), answers(10_000, [400]), stands("servo1", 120, [11_500])) },
      { label: t("토큰이 없으면 401로 막는다"), test: first(answers(8000, [401]), stands("servo1", 120, [9500])) },
    ],
  },
  // ------------------------------------------------------------------ 37
  {
    id: "ch37-1",
    title: t("판단만 떼어 낸 모듈"),
    goal: t("온도를 받아 30도 이상이면 '경보'가 되고, 28도 이하로 내려가야 '정상'으로 돌아오게 하세요. 그 사이에서는 앞의 상태를 지킵니다. 판단하는 코드는 rule.py라는 새 파일에 두고, main.py는 불러다 쓰기만 합니다."),
    hints: [t("코드 위의 ＋ 버튼으로 rule.py를 만듭니다. main.py에서 from rule import Rule처럼 불러옵니다."), t("앞의 상태를 기억해야 하므로 클래스가 알맞습니다. self.alarm을 두고 update(temp)가 새 상태를 돌려주게 합니다. 핀도 화면도 모르는 코드라서 PC에서도 시험할 수 있습니다.")],
    circuit: "bare",
    code: `while True:\n    temp = float(input())\n    print("${t("경보")}" if temp >= 30 else "${t("정상")}")\n`,
    seconds: 6,
    script: type(ALARM),
    checks: [
      { label: t("30도에서 켜지고 28도에서 꺼진다"), test: typed(ALARM) },
      { label: t("판단을 rule.py에서 불러온다"), test: uses(/^\s*(from\s+rule\s+import|import\s+rule)\b/m, t("rule을 import하는 곳이 보이지 않습니다.")) },
    ],
  },
  {
    id: "ch37-2",
    title: t("시험으로 실수 찾기"),
    goal: t("숫자들의 가운데값을 구하는 middle()이 틀릴 때가 있습니다. 답을 아는 경우를 assert로 적어 언제 틀리는지 찾고 고치세요. 숫자가 짝수 개이면 가운데 두 값의 평균입니다."),
    hints: [t("assert middle([5, 1, 9]) == 5처럼 적습니다. 순서가 뒤섞인 것, 짝수 개인 것, 하나뿐인 것을 넣어 봅니다."), t("sorted()로 순서를 맞춘 사본을 만듭니다. n이 짝수이면 n // 2 - 1번과 n // 2번의 평균을 냅니다.")],
    circuit: "bare",
    code: `def middle(v):\n    return v[len(v) // 2]\n\nassert middle([1, 2, 3]) == 2\n\nwhile True:\n    print(middle([float(x) for x in input().split()]))\n`,
    seconds: 4,
    script: type(MIDDLE),
    checks: [
      { label: t("순서가 섞여도 맞다"), test: typed(MIDDLE.slice(0, 2)) },
      { label: t("짝수 개여도 맞다"), test: typed(MIDDLE.slice(2)) },
      { label: t("시험을 더 적었다"), test: (r) => ((r.source.replace(/#.*/g, "").match(/^\s*assert\b/gm)?.length ?? 0) >= 3 ? null : t("assert가 세 줄은 있어야 합니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 38
  {
    id: "ch38-1",
    title: t("같은 답을 두 배 빠르게"),
    goal: t("숫자 2만 개의 제곱을 더하는 일을 스무 번 합니다. 답은 그대로 두고, '시작'이 나온 뒤 답이 나오기까지 0.55초가 넘지 않게 고치세요."),
    hints: [t("함수 밖의 변수는 이름으로 찾느라 느립니다. 함수의 인자나 지역 변수로 받으면 빨라집니다."), t("data[i]를 두 번 찾는 대신 for x in data로 값을 바로 꺼냅니다.")],
    circuit: "bare",
    code: `import array\n\ndata = array.array("h", [(i * 37) % 2000 - 1000 for i in range(20000)])\ntotal = 0\n\ndef energy():\n    global total\n    total = 0\n    for i in range(len(data)):\n        total = total + data[i] * data[i]\n\nprint("${t("시작")}")\nfor _ in range(20):\n    energy()\nprint(total)\n`,
    seconds: 4,
    script: [],
    checks: [
      { label: t("답이 같다"), test: (r) => { const n = r.numbers().at(-1); return n === SQUARES ? null : n === undefined ? t("출력한 숫자가 없습니다.") : t("맞는 값은 {want}인데 {n|이/가} 나왔습니다.", { want: SQUARES, n }); } },
      {
        label: t("0.55초 안에 끝난다"),
        test: (r) => {
          const from = r.lines.find((l) => l.text.includes(t("시작")))?.at;
          const to = r.lines.filter((l) => /\d/.test(l.text)).at(-1)?.at;
          if (from === undefined || to === undefined) return t("'시작'과 답이 모두 나와야 측정할 수 있습니다.");
          return to - from <= 550 ? null : t("{n}초 걸렸습니다.", { n: s(to - from) });
        },
      },
      { label: t("스무 번 계산한다"), test: uses(/range\(20\)/, t("range(20)이 보이지 않습니다.")) },
    ],
  },
  {
    id: "ch38-2",
    title: t("메모리 낭비 줄이기"),
    goal: t("프레임 100개를 만들어 검사합니다. 지금은 프레임마다 512바이트를 새로 잡아 5만 바이트가 넘는 쓰레기가 쌓입니다. 답은 그대로 두고, 마지막에 나오는 늘어난 메모리가 2000바이트를 넘지 않게 고치세요."),
    hints: [t("버퍼를 반복문 밖에서 한 번만 만들고, make()에는 그 버퍼를 넘겨 채우게 합니다."), t("앞 프레임의 값이 남아 있어도 되는지 봅니다. 여기서는 같은 자리에 다시 쓰므로 괜찮습니다.")],
    circuit: "bare",
    code: `import gc\n\ndef make(n):\n    frame = bytearray(512)\n    for k in range(0, 512, 4):\n        frame[k] = n\n        frame[k + 1] = 50\n    return frame\n\ngc.collect()\ngc.disable()    # ${t("쌓이는 양을 보려고 청소를 끈다")}\nbefore = gc.mem_alloc()\ntotal = 0\nfor n in range(100):\n    total += sum(make(n))\nprint(total)\nprint(gc.mem_alloc() - before)\n`,
    seconds: 4,
    script: [],
    checks: [
      { label: t("답이 같다"), test: (r) => { const n = r.numbers()[0]; return n === FRAMES ? null : n === undefined ? t("출력한 숫자가 없습니다.") : t("맞는 값은 {want}인데 {n|이/가} 나왔습니다.", { want: FRAMES, n }); } },
      { label: t("늘어난 메모리가 2000바이트를 넘지 않는다"), test: (r) => { const n = r.numbers()[1]; return n === undefined ? t("메모리가 얼마나 늘었는지 출력하지 않았습니다.") : n <= 2000 ? null : t("{n}바이트 늘었습니다.", { n }); } },
      { label: t("늘어난 양을 그대로 측정한다"), test: uses(/print\(\s*gc\.mem_alloc\(\)\s*-\s*before\s*\)/, t("마지막 줄의 print(gc.mem_alloc() - before)는 그대로 둡니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 39
  {
    id: "ch39-1",
    title: t("버그 두 개 잡기"),
    goal: t("버튼을 누를 때마다 GP15의 LED가 바뀌어야 하는데 그렇지 않습니다. 틀린 곳이 두 군데입니다. 찾아서 고치세요. 회로는 맞습니다."),
    hints: [t("반복문 안에서 print(was, now)로 값을 봅니다. 버튼을 누르지 않았을 때와 눌렀을 때 now가 바뀌나요?"), t("버튼의 다른 쪽은 GND에 연결되어 있습니다. 누르지 않았을 때 1이 되려면 어느 쪽으로 당겨야 할까요? 또 한 번 누른 뒤 was가 어떻게 되는지 따라가 봅니다.")],
    circuit: "debug",
    code: `from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_DOWN)\n\nwas = 1\nwhile True:\n    now = button.value()\n    if was == 1 and now == 0:\n        led.toggle()\n        was = now\n    time.sleep_ms(20)\n`,
    seconds: 9,
    script: [press(1500, 400), press(3500, 400), press(5500, 1000)],
    needs: ["led15"],
    checks: [
      { label: t("누르기 전에는 꺼져 있다"), test: during("led15", false, [[0, 1450]]) },
      { label: t("누를 때마다 바뀐다"), test: first(during("led15", true, [[1600, 3450]]), during("led15", false, [[3600, 5450]]), during("led15", true, [[5600, 9000]])) },
    ],
  },
  {
    id: "ch39-2",
    title: t("마지막 오류를 기억하기"),
    goal: t("버튼을 누르면 work()에서 오류가 발생해 프로그램이 멈춥니다. 오류가 발생하면 이름(ZeroDivisionError)을 파일에 적고 보드를 다시 시작하세요. 다시 켜질 때 적힌 오류가 있으면 한 번 출력하고 지웁니다. LED는 다시 깜빡여야 합니다."),
    hints: [
      t("except Exception as e로 받아 type(e).__name__을 파일에 적은 다음 machine.reset()을 호출합니다."),
      t("프로그램 첫머리에서 파일을 읽어 출력하고 os.remove()로 지웁니다. 파일이 없으면 OSError가 나니 그때는 그냥 넘어갑니다."),
    ],
    circuit: "debug",
    code: `from machine import Pin\nimport machine\nimport os\nimport time\n\nled = Pin(15, Pin.OUT)\n${button}\ndef work():\n    return 10 / button.value()    # ${t("누르면 0으로 나눈다")}\n\n${here}while True:\n    work()\n    led.toggle()\n    time.sleep(0.1)\n`,
    seconds: 11,
    script: [press(3000, 200), { at: 7000, restart: 500 }],
    needs: ["led15"],
    checks: [
      { label: t("오류가 발생하면 다시 시작한다"), test: (r) => { const at = r.raw.starts[1]; return at >= 3000 && at < 4500 ? null : t("보드가 다시 시작하지 않았습니다."); } },
      { label: t("다시 켜져서 오류 이름을 출력한다"), test: (r) => (r.lines.some((l) => l.at >= r.raw.starts[1] && l.at < 7000 && l.text.includes("ZeroDivisionError")) ? null : t("다시 켜진 뒤에 ZeroDivisionError가 나오지 않았습니다.")) },
      { label: t("그다음에 켤 때는 나오지 않는다"), test: (r) => (r.raw.starts.length < 3 ? t("보드가 다시 시작하지 않았습니다.") : r.lines.some((l) => l.at >= 7400 && l.text.includes("ZeroDivisionError")) ? t("지난번에 지웠어야 할 오류가 또 나왔습니다.") : null) },
      { label: t("LED가 다시 깜빡인다"), test: (r) => (r.pulses("led15").filter((p) => p.from > 7500).length >= 8 ? null : t("다시 켜진 뒤 LED가 깜빡이지 않습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 49
  {
    id: "ch49-1",
    title: t("BLDC 거꾸로 돌리기"),
    goal: t("코드는 6스텝을 차례로 걸어 모터를 한쪽으로 돌립니다. 반대쪽으로 한 바퀴 넘게 돌리고, 끝나면 멈춰 있게 하세요."),
    hints: [t("전압의 방향이 도는 쪽으로 회전자가 따라 돕니다. 스텝을 거꾸로 걸면 반대로 돕니다."), t("파이썬에서 -n % 6은 0, 5, 4, 3처럼 줄어듭니다.")],
    circuit: "hall",
    code: `import time\nfrom bldc import Driver3PWM\n\ndriver = Driver3PWM((10, 11, 12), 13)\ndriver.enable()\nfor n in range(36):\n    driver.step(n % 6, 0.15)\n    time.sleep_ms(60)\ndriver.idle()\ndriver.enable(False)\n`,
    seconds: 5,
    script: [],
    needs: ["motor"],
    checks: [
      { label: t("반대쪽으로 한 바퀴 넘게 돈다"), test: (r) => { const n = Math.round(r.angle("motor", 4900) - r.angle("motor", 0)); return n <= -340 ? null : t("돈 각도는 {n}도입니다.", { n }); } },
      { label: t("끝에는 멈춰 있다"), test: speed("motor", 4000, 4900, -3, 3) },
    ],
  },
  {
    id: "ch49-2",
    title: t("딱 두 바퀴"),
    goal: t("6스텝을 걸어 모터를 두 바퀴만 돌리고 멈추세요. 이 모터는 자석의 극이 네 쌍입니다."),
    hints: [t("6스텝을 한 번 다 걸면 전기각으로 한 바퀴입니다. 극이 네 쌍이면 전기각 네 바퀴에 축이 한 바퀴 돕니다."), t("축 한 바퀴는 6 × 4 = 24스텝입니다. 마지막 스텝을 잠깐 걸어 둔 채 멈춘 다음 끕니다.")],
    circuit: "hall",
    code: `import time\nfrom bldc import Driver3PWM\n\ndriver = Driver3PWM((10, 11, 12), 13)\ndriver.enable()\nfor n in range(12):\n    driver.step(n % 6, 0.15)\n    time.sleep_ms(60)\ndriver.idle()\ndriver.enable(False)\n`,
    seconds: 6,
    script: [],
    needs: ["motor"],
    checks: [
      { label: t("두 바퀴를 돈다"), test: (r) => { const n = Math.round(Math.abs(r.angle("motor", 5900) - r.angle("motor", 0))); return Math.abs(n - 720) <= 40 ? null : t("돈 각도는 {n}도입니다.", { n }); } },
      { label: t("끝에는 멈춰 있다"), test: speed("motor", 5000, 5900, -3, 3) },
    ],
  },
  // ------------------------------------------------------------------ 50
  {
    id: "ch50-1",
    title: t("ESC를 무장하고 천천히 올리기"),
    goal: t("ESC는 스로틀 0%를 받은 뒤에야 모터를 돌립니다. 0%를 3초 보내 무장한 다음, 2초에 걸쳐 20%까지 천천히 올리고, 2초 동안 유지했다가 0%로 내리세요."),
    hints: [t("throttle(0)을 호출하고 3초 기다리면 ESC가 무장합니다."), t("0부터 20까지 1씩 올리면서 0.1초씩 쉬면 2초가 걸립니다.")],
    circuit: "esc",
    code: `from machine import Pin, PWM\nimport time\n\nesc = PWM(Pin(16), freq=50, duty_ns=1_000_000)    # ${t("1000 µs: 0%")}\n\ndef throttle(percent):\n    esc.duty_ns((1000 + 10 * percent) * 1000)\n\nthrottle(20)\ntime.sleep(4)\nthrottle(0)\n`,
    seconds: 10,
    script: [],
    needs: ["esc"],
    checks: [
      { label: t("무장하는 동안 돌지 않는다"), test: speed("esc", 0, 2900, -1, 1) },
      { label: t("천천히 빨라진다"), test: (r) => { const [a, b, c] = [3800, 4400, 5600].map((at) => r.rpm("esc", at, at + 100)); return c < 1000 ? t("{at}초의 회전수는 {n} rpm입니다.", { at: 5.6, n: Math.round(c) }) : a < 0.75 * c && a < b && b < 0.95 * c ? null : t("3.8, 4.4, 5.6초의 회전수: {list} rpm", { list: [a, b, c].map(Math.round).join(", ") }); } },
      { label: t("2초 유지하고 멈춘다"), test: first(speed("esc", 5700, 6700, 3000, 9000), speed("esc", 9300, 9900, -100, 100)) },
    ],
  },
  {
    id: "ch50-2",
    title: t("손잡이가 내려와 있어야 출발"),
    goal: t("가변저항으로 스로틀을 0%에서 30%까지 정합니다. 그런데 손잡이가 올라간 채로 전원을 켜면 모터가 갑자기 돌아 위험합니다. 손잡이를 끝까지 내린 적이 있어야 그때부터 손잡이를 따르게 하세요."),
    hints: [t("무장이 끝난 뒤, 손잡이가 5% 아래로 내려올 때까지 throttle(0)을 보내며 기다립니다."), t("기다리는 동안에도 0% 신호를 끊지 않습니다. PWM은 한 번 정하면 계속 나가니 while 안에서는 손잡이만 읽으면 됩니다.")],
    circuit: "esc",
    code: `from machine import ADC, Pin, PWM\nimport time\n\nesc = PWM(Pin(16), freq=50, duty_ns=1_000_000)    # ${t("1000 µs: 0%")}\npot = ADC(26)\n\ndef throttle(percent):\n    esc.duty_ns(int((1000 + 10 * percent) * 1000))\n\ndef knob():\n    """${t("손잡이 위치, 0~100")}"""\n    return pot.read_u16() * 100 / 65535\n\nthrottle(0)\ntime.sleep(3)\nwhile True:\n    throttle(knob() * 0.3)\n    time.sleep_ms(50)\n`,
    seconds: 13,
    script: [{ at: 50, set: ["pot26", "position", 0.6] }, { at: 6000, set: ["pot26", "position", 0] }, { at: 8000, set: ["pot26", "position", 0.5] }, { at: 11_000, set: ["pot26", "position", 0] }],
    needs: ["esc", "pot26"],
    checks: [
      { label: t("손잡이를 내리기 전에는 돌지 않는다"), test: speed("esc", 0, 7900, -1, 1) },
      { label: t("내렸다 올리면 따라 돈다"), test: speed("esc", 9500, 10_900, 3000, 5500) },
      { label: t("다시 내리면 멈춘다"), test: speed("esc", 12_400, 12_900, -300, 300) },
    ],
  },
];
