// The exercises of chapters 11 to 22 (see lessons.test.ts).
import { test } from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs/promises";
import { chapterOf, CIRCUITS, circuit, LESSONS, PART_BY_KIND, tryAll, wired, type Case } from "./answers.ts";

const CODE = (id: string): string => LESSONS.find((l: { id: string }) => l.id === id).code;

const SMALL = (...lines: string[]) => `${lines.join("\n")}\n`;
/** The program an exercise starts with, with something put in another's place. */
function change(id: string, ...pairs: [string, string][]): string {
  let code = CODE(id);
  for (const [a, b] of pairs) {
    assert.ok(code.includes(a), `${id}: ${a}`);
    code = code.replace(a, b);
  }
  return code;
}

const TALK = (word: string, other: string) => SMALL("from machine import Pin", "led = Pin(15, Pin.OUT)", "while True:", `    word = ${word}`, '    if word == "on":', "        led.on()", '    elif word == "off":', "        led.off()", "    else:", `        ${other}`);
const LINES = '    if data:\n        buf += data\n    while b"\\n" in buf:\n        line, buf = buf.split(b"\\n", 1)\n        print(line.decode())\n';
const COUNT = (path: string) => change("ch13-1", ["n = 1\n", `try:\n    with open("${path}") as f:\n        n = int(f.read())\nexcept OSError:\n    n = 0\nn += 1\nwith open("${path}", "w") as f:\n    f.write(str(n))\n`]);
const LOG = (mode: string, loop: string) => change("ch13-2", ['f = open(PATH, "w")\n', `try:\n    with open(PATH) as f:\n        print(len(f.readlines()))\nexcept OSError:\n    print(0)\nf = open(PATH, "${mode}")\n`], ["    time.sleep(0.5)\n", loop]);
const BAR = (body: string) => change("ch14-1", ["oled.fill_rect(0, 32, 40, 16, 1)\noled.show()\n", `while True:\n${body}    oled.show()\n    time.sleep_ms(50)\n`]);
const BALL = (step: number, last: number, clear = "    oled.fill(0)\n") => `${CODE("ch14-2").split("\nx = 0")[0]}\nx = 0\ndx = ${step}\nwhile True:\n${clear}    oled.fill_rect(x, 28, 8, 8, 1)\n    oled.show()\n    x += dx\n    if x <= 0 or x >= ${last}:\n        dx = -dx\n        x = max(0, min(${last}, x))\n    time.sleep_ms(20)\n`;
const RULER = (cm: string) => `${CODE("ch15-1")}while True:\n    trig.on()\n    time.sleep_us(10)\n    trig.off()\n    us = time_pulse_us(echo, 1, 30000)\n    print("{:.1f} cm".format(${cm}))\n    time.sleep(0.5)\n`;
const ALARM = (body: string) => change("ch15-2", ["    print(sensor.distance_cm())\n    time.sleep(0.1)\n", `    d = sensor.distance_cm() or 999\n${body}`]);
const COLOR = (v: number, cold = "t < 18") => `${CODE("ch16-1")}while True:\n    ds.convert_temp()\n    time.sleep_ms(750)\n    t = ds.read_temp(rom)\n    np.fill((0, 0, ${v}) if ${cold} else (${v}, 0, 0) if t > 26 else (0, ${v}, 0))\n    np.write()\n`;
const HUMID = (body: string) => change("ch16-2", ["    print(humidity)\n", `    n = round(humidity * 8 / 100)\n${body}    np.write()\n`]);
const GATE = (wait: string) => `${CODE("ch17-1")}gate.angle(0)\nwhile True:\n    if button.value() == 0:\n        gate.angle(90)\n        time.sleep(${wait})\n        gate.angle(0)\n    time.sleep_ms(10)\n`;
const DOOR = (ms: number) => change("ch17-2", ["door.angle(180)\n", `for a in range(181):\n    door.angle(a)\n    time.sleep_ms(${ms})\n`]);
const FAN = (second: string, end = "pwm.duty_u16(0)\n") => `${CODE("ch18-1")}stby.on()\npwm.duty_u16(40000)\nain1.on()\ntime.sleep(2)\nain2.on()\ntime.sleep(1)\n${second}\ntime.sleep(2)\nain1.on()\nain2.on()\n${end}`;
const TICK = (body: string) => change("ch19-1", ["hand.move(1024)\nhand.run_to_end()\n", body]);
const PIO = (id: string, body: string) => CODE(id).replace(/    wrap_target\(\)[^]*?    wrap\(\)\n/, `    wrap_target()\n${body}    wrap()\n`);
const HOLD = (label: string, n: number, more = "") => `    set(x, ${n - 1})\n    label("${label}")\n${more}    jmp(x_dec, "${label}")    [31]\n`;
const TWO = (a: string, b: string) => PIO("ch20-2", `    set(pins, ${a})\n${HOLD("a", 20)}    set(pins, ${b})\n${HOLD("b", 20)}`).replace("set_init=rp2.PIO.OUT_LOW", "set_init=(rp2.PIO.OUT_LOW, rp2.PIO.OUT_LOW)");
const TASKS = (sleep: string) => change("ch21-1", ["async def main():\n    await blink()\n", `async def lamp():\n    while True:\n        if button.value() == 0:\n            red.on()\n            ${sleep}\n            red.off()\n        await asyncio.sleep_ms(10)\n\nasync def main():\n    asyncio.create_task(blink())\n    asyncio.create_task(lamp())\n    n = 0\n    while True:\n        print(n)\n        n += 1\n        await asyncio.sleep(1)\n`]);
const CORES = (loop: string) => change("ch21-2", ["print(work())\nwhile True:\n    led.toggle()\n    time.sleep(0.2)\n", `result = None\ndef job():\n    global result\n    result = work()\n_thread.start_new_thread(job, ())\n${loop}`]);
const DOZE = (rest: string) => change("ch22-1", ["    led.toggle()\n    time.sleep(1)\n", `    led.on()\n    time.sleep_ms(50)\n    led.off()\n    ${rest}\n`]);
const WAKE = (count: string) => `${change("ch22-2", ["n = 1\n", count])}deepsleep(2000)\n`;
const FILE_COUNT = 'try:\n    n = int(open("n.txt").read()) + 1\nexcept OSError:\n    n = 1\nwith open("n.txt", "w") as f:\n    f.write(str(n))\n';

const CASES: Record<string, Case> = {
  "ch11-1": {
    right: [[TALK("input().strip().lower()", 'print("?", word)')]],
    wrong: [
      [TALK("input()", 'print("?", word)'), /대문자도 알아듣는다/],
      [TALK("input().lower()", "led.off()"), /물음표로 시작하는 줄이 없습니다/],
    ],
  },
  "ch11-2": {
    right: [[change("ch11-2", ["    if data:\n        print(data)\n", LINES])]],
    wrong: [
      [change("ch11-2", ["    if data:\n        print(data)\n", LINES.replace("while b", "if b").replace("        print(line.decode())", "        print(line.decode()); buf = b''")]), /출력한 (줄|문장): /],
      [change("ch11-2", ["data = uart.read()", "data = uart.readline()"], ["print(data)", "print(data.decode().strip())"]), /출력한 줄: T=2/],
    ],
  },
  "ch12-1": {
    right: [[change("ch12-1", ["print(data[0])", "print(data[0] + (data[1] >> 6) * 0.25)"])]],
    wrong: [[change("ch12-1", ["print(data[0])", "print(data[0] + data[1])"]), /21\.5인데 149/]],
  },
  "ch12-2": {
    right: [[change("ch12-2", ["    print(b)\n", "    led.value((b >> 4) * 10 + (b & 15) < 30)\n"])], [change("ch12-2", ["    print(b)\n", "    led.value(b < 0x30)\n"])]],
    wrong: [[change("ch12-2", ["    print(b)\n", "    led.value(b < 30)\n"]), /0~29초에 켜져 있다: 2~29\.9초에 led15가 꺼져/]],
  },
  "ch13-1": {
    right: [[COUNT("/sd/count.txt")]],
    wrong: [
      [COUNT("/count.txt"), /^SD 카드에 저장한다/],
      [change("ch13-1", ["n = 1\n", 'n = int(open("/sd/count.txt").read())\n']), /ENOENT/],
    ],
  },
  "ch13-2": {
    right: [[LOG("a", "    f.flush()\n    time.sleep(0.5)\n")]],
    wrong: [
      [LOG("a", "    time.sleep(0.5)\n"), /전원이 끊기기 전에 쓴 줄이 남아 있다.*숫자는 0/],
      [LOG("w", "    f.flush()\n    time.sleep(0.5)\n"), /^다시 켜져도 앞의 기록에 이어 쓴다/],
    ],
  },
  "ch14-1": {
    right: [[BAR("    oled.fill(0)\n    oled.fill_rect(0, 32, pot.read_u16() * 128 // 65535, 16, 1)\n")]],
    wrong: [
      [BAR("    oled.fill_rect(0, 32, pot.read_u16() * 128 // 65535, 16, 1)\n"), /60%일 때.*칸은 128개/],
      [BAR("    oled.fill(0)\n    oled.fill_rect(0, 32, pot.read_u16() * 100 // 65535, 16, 1)\n"), /100%일 때.*칸은 100개/],
    ],
  },
  "ch14-2": {
    right: [[BALL(3, 120)], [BALL(5, 120)]],
    wrong: [
      [BALL(3, 120, ""), /흔적이 없다: /],
      [BALL(3, 128), /공이 화면에 다 보이지/],
      [BALL(1, 120), /닿은 횟수|초가 걸립니다/],
    ],
  },
  "ch15-1": {
    right: [[RULER("us * 0.0343 / 2")], [RULER("us / 58")]],
    wrong: [[RULER("us * 0.0343"), /80인데 1[56]\d/]],
  },
  "ch15-2": {
    right: [[ALARM("    if d < 50:\n        buzzer.duty_u16(32768)\n        time.sleep(0.1)\n    if d >= 20:\n        buzzer.duty_u16(0)\n    time.sleep(0.1)\n")]],
    wrong: [
      [ALARM("    buzzer.duty_u16(32768 if d < 50 else 0)\n    time.sleep(0.1)\n"), /^20~50 cm이면 끊어서.*1번/],
      [ALARM("    if d < 50:\n        buzzer.duty_u16(32768)\n        time.sleep(0.1)\n    buzzer.duty_u16(0)\n    time.sleep(0.1)\n"), /%만 울렸습니다/],
    ],
  },
  "ch16-1": {
    right: [[COLOR(40)]],
    wrong: [
      [COLOR(255), /가장 큰 색 값은 255/],
      [COLOR(40, "t < 5"), /파랑이어야/],
      [COLOR(40).replace("    np.write()\n", ""), /초록이어야/],
    ],
  },
  "ch16-2": {
    right: [[HUMID("    for i in range(8):\n        np[i] = (0, 0, 40) if i < n else (0, 0, 0)\n")]],
    wrong: [
      [HUMID("    for i in range(n):\n        np[i] = (0, 0, 40)\n"), /25%에서 2개가 켜진다/],
      [HUMID("    np.fill((0, 0, 0))\n    np[n - 1] = (0, 0, 40)\n"), /켜진 LED: 4/],
    ],
  },
  "ch17-1": {
    right: [[GATE("3")]],
    wrong: [
      [GATE("1"), /누르면 올라간다: 3초에 90도/],
      [`${CODE("ch17-1")}while button.value():\n    pass\ngate.angle(90)\n`, /누르기 전에는 내려가 있다/],
    ],
  },
  "ch17-2": { right: [[DOOR(17)]], wrong: [[DOOR(5), /0\.2초 동안/], [DOOR(30), /빠르기|180도여야/]] },
  "ch17-3": {
    right: [[`${CODE("ch17-3")}while True:\n    needle.angle(pot.read_u16() * 180 / 65535)\n    time.sleep_ms(20)\n`]],
    wrong: [[`${CODE("ch17-3")}while True:\n    needle.angle(180 - pot.read_u16() * 180 / 65535)\n    time.sleep_ms(20)\n`, /0도여야 하는데 1[67]\d도/]],
  },
  "ch18-1": {
    right: [[FAN("ain1.off()")]],
    wrong: [
      [FAN("ain2.off()"), /같은 쪽으로/],
      [FAN("ain1.off()").replace("stby.on()\n", ""), /초에 0도 돌았/],
      [FAN("ain1.off()").replace(/ain1\.on\(\)\nain2\.on\(\)\n.*$/s, ""), /끝에는 멈춰 있다/],
    ],
  },
  "ch18-2": {
    right: [[change("ch18-2", ["motor.speed(1.0)\nwhile abs(enc.read()) < 2800:\n    pass\n", "while True:\n    left = 2800 - abs(enc.read())\n    if left <= 20:\n        break\n    motor.speed(0.6 if left > 1400 else 0.2)\n    time.sleep_ms(2)\n"])]],
    wrong: [[change("ch18-2", ["< 2800", "< 1400"]), /돈 각도는/]],
  },
  "ch19-1": {
    right: [[TICK("due = time.ticks_ms()\nn = 0\nwhile True:\n    n += 1\n    hand.move_to(round(n * 4096 / 60))\n    hand.run_to_end()\n    due = time.ticks_add(due, 1000)\n    time.sleep_ms(max(0, time.ticks_diff(due, time.ticks_ms())))\n")]],
    wrong: [
      [TICK("while True:\n    hand.move(68)\n    hand.run_to_end()\n    time.sleep(1)\n"), /^10초에 60도를 간다: 돈 각도는 [45]\d/],
      [TICK("import machine\nwhile True:\n    hand.move(1)\n    hand.run_to_end()\n    time.sleep_us(14000)\n"), /움직인 횟수: 1$/m],
    ],
  },
  "ch19-2": {
    right: [[change("ch19-2", ["max_speed=500", "max_speed=1000"])]],
    wrong: [[change("ch19-2", ["max_speed=500", "max_speed=2000"]), /가장 멀리 간 각도는|반 바퀴도/]],
  },
  "ch20-1": {
    right: [[PIO("ch20-1", `    set(pins, 1)\n${HOLD("on", 10)}    set(pins, 0)\n${HOLD("off", 20, "    nop()    [31]\n")}`)]],
    wrong: [
      [PIO("ch20-1", `    set(pins, 1)\n${HOLD("on", 20)}    set(pins, 0)\n${HOLD("off", 30)}`), /0\.2\d?초 동안 켜져/],
      [SMALL("from machine import Pin", "import time", "led = Pin(15, Pin.OUT)", "while True:", "    led.on()", "    time.sleep(0.1)", "    led.off()", "    time.sleep(0.4)"), /^PIO를 쓴다/],
    ],
  },
  "ch20-2": {
    right: [[TWO("0b01", "0b10")]],
    wrong: [[TWO("0b11", "0b00"), /함께 켜져|둘 다 꺼져/], [TWO("0b01", "0b00"), /둘 다 꺼져/]],
  },
  "ch21-1": {
    right: [[TASKS("await asyncio.sleep(1)")]],
    wrong: [[TASKS("import time; time.sleep(1)"), /박자가 흔들리지 않는다: /]],
  },
  "ch21-2": {
    right: [[CORES("shown = False\nwhile True:\n    led.toggle()\n    time.sleep(0.2)\n    if result is not None and not shown:\n        print(result)\n        shown = True\n")]],
    wrong: [
      [CORES("while result is None:\n    led.toggle()\n    time.sleep(0.2)\nprint(result)\n"), /깜빡임이 멈췄/],
      [CORES("while True:\n    led.toggle()\n    time.sleep(0.2)\n    if result is not None:\n        print(result)\n"), /번 출력했/],
    ],
  },
  "ch22-1": {
    right: [[DOZE("lightsleep(1950)")]],
    wrong: [[DOZE("time.sleep_ms(1950)"), /^꺼진 동안 lightsleep/], [DOZE("lightsleep(1000)"), /1\.05초마다/]],
  },
  "ch22-2": {
    right: [
      [WAKE(FILE_COUNT)],
      [WAKE("import machine\nmem = machine.mem_backup()\nmem[0] += 1\nn = mem[0]\n")],
    ],
    wrong: [
      [WAKE("n = 1\n"), /횟수: 1, 1, 1/],
      [`${change("ch22-2", ["n = 1\n", FILE_COUNT])}time.sleep(2)\n`, /켜진 횟수: 1/],
    ],
  },
};

test("every exercise has hints and a circuit", () => {
  const ids = LESSONS.map((l: { id: string }) => l.id);
  assert.deepEqual(ids, [...new Set(ids)].sort());
  for (const l of LESSONS) {
    assert.ok(l.hints.length >= 2 && l.checks.length >= 2, l.id);
    assert.ok(CIRCUITS[l.circuit], l.id);
    assert.ok(wired(chapterOf(l.id)), l.id);
    const parts = circuit(l.circuit).parts;
    const used = l.script.flatMap((s: { press?: string; set?: string[] }) => s.press ?? s.set?.[0] ?? []);
    for (const id of [...used, ...(l.needs ?? [])]) assert.ok(parts.some((p: { id: string }) => p.id === id), `${l.id}: ${id}`);
    for (const { set } of l.script) if (set) assert.ok(set[1] in PART_BY_KIND[parts.find((p: { id: string }) => p.id === set[0]).kind].props, `${l.id}: ${set[1]}`);
  }
});

test("every exercise has answers in one of the tests", async () => {
  const text = await Promise.all(["lessons", "devices"].map((f) => fs.readFile(new URL(`${f}.test.ts`, import.meta.url), "utf8")));
  for (const { id } of LESSONS) assert.ok(text.some((t) => t.includes(`"${id}": {`)), id);
});

tryAll(CASES);
