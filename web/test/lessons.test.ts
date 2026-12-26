// Every exercise: the program it starts with fails, a right answer passes, and
// the mistakes a student is likely to make are told by the check they belong to.
// (Chapters 4 to 10; the later ones are in devices.test.ts.)
import { tryAll, type Case, type Edit } from "./answers.ts";

const PIN = "from machine import Pin\nimport time\n";
const PB = `${PIN}led = Pin(15, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\n`;
const PWM = `from machine import Pin, PWM\nimport time\nled = PWM(Pin(15), freq=1000, duty_u16=0)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\nbuzzer = PWM(Pin(18), freq=659, duty_u16=0)\n`;
const ADC = "from machine import ADC, Pin\nimport time\nled = Pin(15, Pin.OUT)\n";
const ohms = (v: string): Edit => (c) => void (c.parts.find((p) => p.id === "r15")!.props.ohms = v);
const LEVELS = (list: string) => `${PWM}levels = ${list}\ni = 0\nwas = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        i = (i + 1) % len(levels)\n        led.duty_u16(levels[i])\n        time.sleep_ms(20)\n    was = now\n    time.sleep_ms(5)\n`;
const SWEEP = (step: number, ms: number) => `${PWM}while True:\n    for d in range(0, 65536, ${step}):\n        led.duty_u16(d)\n        time.sleep_ms(${ms})\n    for d in range(65535, -1, -${step}):\n        led.duty_u16(d)\n        time.sleep_ms(${ms})\n`;
const BELL = (tone: string) => `${PWM}def ring():\n    for f in ${tone}:\n        buzzer.freq(f)\n        buzzer.duty_u16(32768)\n        time.sleep(0.4)\n    buzzer.duty_u16(0)\nwas = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        ring()\n    was = now\n    time.sleep_ms(10)\n`;

const CASES: Record<string, Case> = {
  "ch04-1": {
    right: [[`${PIN}Pin(15, Pin.OUT).on()\n`], [`${PIN}Pin(15, Pin.OUT, value=1)\nwhile True:\n    time.sleep(1)\n`]],
    wrong: [
      [`${PIN}Pin(14, Pin.OUT).on()\n`, /led15가 한 번도 켜지지/],
      [`${PIN}p = Pin(15, Pin.OUT)\np.on()\ntime.sleep(1.5)\np.off()\n`, /꺼져 있던 때/],
      [`${PIN}Pin(15, Pin.OUT).on(\n`, /SyntaxError/],
    ],
  },
  "ch04-2": {
    right: [[`${PIN}Pin(15, Pin.OUT).on()\n`, ohms("2.2k")]],
    wrong: [
      [`${PIN}Pin(15, Pin.OUT).on()\n`, /밝기는 10\d?0?%/, ohms("330")],
      [`${PIN}Pin(15, Pin.OUT).on()\n`, /없는 부품: led15/, (c) => void c.parts.splice(c.parts.findIndex((p) => p.id === "led15"), 1)],
      [`from machine import Pin, PWM\nPWM(Pin(15), freq=1000, duty_u16=32768)\n`, /저항값으로 줄여/],
    ],
  },
  "ch05-1": {
    right: [[`${PIN}led = Pin(15, Pin.OUT)\nwhile True:\n    for s in (0.1, 0.7):\n        led.on()\n        time.sleep(0.1)\n        led.off()\n        time.sleep(s)\n`]],
    wrong: [[`${PIN}led = Pin(15, Pin.OUT)\nwhile True:\n    led.toggle()\n    time.sleep(0.1)\n`, /차례로 0\.1, 0\.1/]],
  },
  "ch05-2": {
    right: [[`${PIN}leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\nwhile True:\n    for i in (0, 1, 2, 3, 2, 1):\n        leds[i].on()\n        time.sleep(0.15)\n        leds[i].off()\n`]],
    wrong: [
      [`${PIN}leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\nwhile True:\n    for l in leds:\n        l.on()\n        time.sleep(0.15)\n        l.off()\n`, /켜진 순서: 12, 13, 14, 15, 12/],
      [`${PIN}leds = [Pin(n, Pin.OUT) for n in (12, 13, 14, 15)]\nwhile True:\n    for l in leds:\n        l.toggle()\n        time.sleep(0.15)\n`, /두 개가 함께/],
    ],
  },
  "ch05-3": {
    right: [[`${PIN}leds = [[Pin(12, Pin.OUT), 300, time.ticks_ms()], [Pin(15, Pin.OUT), 500, time.ticks_ms()]]\nwhile True:\n    for l in leds:\n        if time.ticks_diff(time.ticks_ms(), l[2]) >= l[1]:\n            l[2] = time.ticks_add(l[2], l[1])\n            l[0].toggle()\n    time.sleep_ms(1)\n`], [`${PIN}from machine import Timer\na = Pin(12, Pin.OUT)\nb = Pin(15, Pin.OUT)\nTimer(period=300, callback=lambda t: a.toggle())\nTimer(period=500, callback=lambda t: b.toggle())\n`]],
    wrong: [[`${PIN}a = Pin(12, Pin.OUT)\nb = Pin(15, Pin.OUT)\nwhile True:\n    a.toggle()\n    time.sleep(0.3)\n    b.toggle()\n    time.sleep(0.5)\n`, /0\.8초 만에/]],
  },
  "ch06-1": {
    right: [[`${PB}while True:\n    led.value(not button.value())\n    time.sleep_ms(10)\n`]],
    wrong: [
      [`${PB}while True:\n    led.value(button.value())\n`, /누르지 않으면 꺼져 있다/],
      [`${PB}while True:\n    if not button.value():\n        led.on()\n`, /1\.95~2\.48초/],
    ],
  },
  "ch06-2": {
    right: [[`${PB}was = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        led.toggle()\n        time.sleep_ms(20)\n    was = now\n`], [`${PB}while True:\n    if not button.value():\n        led.toggle()\n        time.sleep_ms(20)\n        while not button.value():\n            pass\n        time.sleep_ms(20)\n`]],
    wrong: [[`${PB}while True:\n    if not button.value():\n        led.toggle()\n        time.sleep(0.3)\n`, /한 번만 반전된다/]],
  },
  "ch06-3": {
    right: [[`${PB}while True:\n    if not button.value():\n        t0 = time.ticks_ms()\n        if led.value():\n            led.off()\n        else:\n            while not button.value():\n                if time.ticks_diff(time.ticks_ms(), t0) > 1000:\n                    led.on()\n        time.sleep_ms(20)\n        while not button.value():\n            time.sleep_ms(5)\n    time.sleep_ms(5)\n`]],
    wrong: [[`${PB}was = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        led.toggle()\n        time.sleep_ms(20)\n    was = now\n`, /짧게 누르면 켜지지 않는다/]],
  },
  "ch07-1": {
    right: [[`${PB}count = 0\ndef pressed(p):\n    global count\n    count += 1\nbutton.irq(handler=pressed, trigger=Pin.IRQ_FALLING)\nwhile True:\n    print("n", count)\n    time.sleep(1)\n`]],
    wrong: [[`${PB}count = 0\nwhile True:\n    if not button.value():\n        count += 1\n    print(count)\n    time.sleep(1)\n`, /마지막에 출력한 숫자는 0/]],
  },
  "ch07-2": {
    right: [[`${PB}import random\nt1 = None\ndef f(p):\n    global t1\n    if t1 is None:\n        t1 = time.ticks_ms()\ntime.sleep_ms(random.randint(1000, 3000))\nled.on()\nt0 = time.ticks_ms()\nbutton.irq(f, Pin.IRQ_FALLING)\nwhile t1 is None:\n    time.sleep_ms(10)\nprint(time.ticks_diff(t1, t0), "ms")\n`]],
    wrong: [
      [`${PB}t0 = time.ticks_ms()\ntime.sleep(1.5)\nled.on()\nwhile button.value():\n    pass\nprint(time.ticks_diff(time.ticks_ms(), t0))\n`, /230 ms 뒤에 눌렀는데 17/],
      [`${PB}led.on()\nt0 = time.ticks_ms()\nwhile button.value():\n    pass\nprint(time.ticks_diff(time.ticks_ms(), t0))\n`, /0초에 켜졌/],
    ],
  },
  "ch08-1": {
    right: [
      [`${PIN}light = Pin(11, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\nend = None\nwhile True:\n    if not button.value():\n        end = time.ticks_add(time.ticks_ms(), 3000)\n        light.on()\n    if end is not None and time.ticks_diff(end, time.ticks_ms()) <= 0:\n        light.off()\n        end = None\n    time.sleep_ms(5)\n`],
      [`${PIN}from machine import Timer\nlight = Pin(11, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\ntm = Timer()\ndef f(p):\n    light.on()\n    tm.init(mode=Timer.ONE_SHOT, period=3000, callback=lambda t: light.off())\nbutton.irq(f, Pin.IRQ_FALLING)\n`],
    ],
    wrong: [[`${PIN}light = Pin(11, Pin.OUT)\nbutton = Pin(17, Pin.IN, Pin.PULL_UP)\nwhile True:\n    if not button.value():\n        light.on()\n        time.sleep(3)\n        light.off()\n`, /3초가 새로 시작/]],
  },
  "ch08-2": {
    right: [[`${PIN}button = Pin(17, Pin.IN, Pin.PULL_UP)\nt0 = None\nwas = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        t = time.ticks_ms()\n        if t0 is None:\n            t0 = t\n            print("start")\n        else:\n            print("{:.2f} s".format(time.ticks_diff(t, t0) / 1000))\n            t0 = None\n        time.sleep_ms(20)\n    was = now\n    time.sleep_ms(1)\n`]],
    wrong: [[`${PIN}button = Pin(17, Pin.IN, Pin.PULL_UP)\nt0 = 0\nwas = 1\nwhile True:\n    now = button.value()\n    if was and not now:\n        t = time.ticks_ms()\n        print(time.ticks_diff(t, t0) / 1000)\n        t0 = t\n        time.sleep_ms(20)\n    was = now\n`, /소수점 아래/]],
  },
  "ch09-1": {
    right: [[SWEEP(655, 15)], [`${PWM}import math\nwhile True:\n    led.duty_u16(int((1 - math.cos(time.ticks_ms() / 1000 * 2)) * 32767))\n    time.sleep_ms(10)\n`]],
    wrong: [
      [`${PWM}while True:\n    for d in range(0, 65536, 655):\n        led.duty_u16(d)\n        time.sleep_ms(30)\n`, /9\d%에서 \d%로 뛰었/],
      [SWEEP(655, 3), /한 번에 0\.\d+초가/],
      [SWEEP(16000, 500), /뛰었습니다/],
    ],
  },
  "ch09-2": {
    right: [[LEVELS("[0, 13000, 65535]")]],
    wrong: [[LEVELS("[0, 40000, 65535]"), /밝기가 6\d%/], [LEVELS("[0, 13000, 65535, 13000]"), /세 번째 누름: 꺼짐/]],
  },
  "ch09-3": {
    right: [[BELL("(659, 523)")]],
    wrong: [[BELL("(523, 659)"), /523 Hz 0\.\d+초, 659 Hz/], [BELL("(659, 523)").replace("    buzzer.duty_u16(0)\n", ""), /들린 소리/]],
  },
  "ch10-1": {
    right: [[`${ADC}pot = ADC(26)\nwhile True:\n    print(round(pot.read_u16() * 100 / 65535))\n    time.sleep(0.5)\n`]],
    wrong: [
      [`${ADC}pot = ADC(26)\nwhile True:\n    print(pot.read_u16())\n    time.sleep(0.5)\n`, /25인데 16\d\d\d/],
      [`${ADC}pot = ADC(26)\nwhile True:\n    print(pot.read_u16() * 100 / 65535)\n    time.sleep(0.5)\n`, /출력한 줄: /],
    ],
  },
  "ch10-2": {
    right: [[`${ADC}light = ADC(27)\nwhile True:\n    v = light.read_u16()\n    if v < 30000:\n        led.on()\n    elif v > 50000:\n        led.off()\n    time.sleep(0.1)\n`]],
    wrong: [
      [`${ADC}light = ADC(27)\nwhile True:\n    led.value(light.read_u16() < 30000)\n    time.sleep(0.1)\n`, /조금 밝아져도 켜져 있다/],
      [`${ADC}light = ADC(27)\nwhile True:\n    led.value(light.read_u16() < 50000)\n    time.sleep(0.1)\n`, /아직 꺼져 있다/],
    ],
  },
  "ch10-3": {
    right: [[`${ADC}sensor = ADC(ADC.CORE_TEMP)\nwhile True:\n    c = 27 - (sensor.read_u16() * 3.3 / 65535 - 0.706) / 0.001721\n    print("{:.1f}".format(c))\n    led.value(c > 40)\n    time.sleep(1)\n`]],
    wrong: [[`${ADC}sensor = ADC(ADC.CORE_TEMP)\nwhile True:\n    c = 27 + (sensor.read_u16() * 3.3 / 65535 - 0.706) / 0.001721\n    print(c)\n    led.value(c > 40)\n    time.sleep(1)\n`, /50도인데/]],
  },
};

tryAll(CASES);
