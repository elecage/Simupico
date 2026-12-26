import test from "node:test";
import assert from "node:assert/strict";
import { run } from "./headless.mjs";

const go = async (src, options) => {
    const r = await run({ "/main.py": src }, options);
    assert.equal(r.failure, undefined);
    return { ...r, text: r.out.split("MicroPython v1.29.0")[0].replaceAll("\r\n", "\n") };
};
const visual = (r, id, seconds = 0.1) => {
    r.board.frame(r.host.now, 0);
    return JSON.parse(r.board.frame(r.host.now + seconds * 1e9, seconds)).find((v) => v.id === id);
};

test("an LED behind a resistor follows PWM", async () => {
    const r = await go("from machine import Pin, PWM\np = PWM(Pin(15), freq=1000, duty_u16=16384)\nimport time\ntime.sleep(1)", {
        parts: { r1: ["resistor", { ohms: "330" }], led1: ["led-5mm", { color: "red" }] },
        wires: [["mcu.GP15", "r1.1"], ["r1.2", "led1.A"], ["led1.K", "mcu.GND"]],
    });
    const v = visual(r, "led1");
    assert.ok(v.brightness[0] > 0.15 && v.brightness[0] < 0.27, JSON.stringify(v));
});

test("a button on the internal pull-up interrupts", async () => {
    const { text } = await go(`
from machine import Pin
import time
b = Pin(14, Pin.IN, Pin.PULL_UP)
n = 0
def f(p):
    global n
    n += 1
b.irq(f, Pin.IRQ_FALLING)
time.sleep(1)
print(n, b.value())`, {
        parts: { sw: ["tact-switch"] },
        wires: [["mcu.GP14", "sw.1a"], ["sw.2a", "mcu.GND"]],
        script: [
            { at: 200, do: (h) => h.board.press("sw", true) },
            { at: 300, do: (h) => h.board.press("sw", false) },
            { at: 500, do: (h) => h.board.press("sw", true) },
        ],
    });
    assert.equal(text, "2 0\n");
});

test("a potentiometer on the ADC", async () => {
    const { text } = await go("from machine import ADC\na = ADC(26)\nprint(sum(a.read_u16() for _ in range(100)) // 100)", {
        parts: { p: ["potentiometer", { position: 0.25 }] },
        wires: [["p.1", "mcu.GND"], ["p.2", "mcu.3V3"], ["p.W", "mcu.GP26"]],
    });
    assert.ok(Math.abs(Number(text) - 16384) < 200, text);
});

test("I2C finds a sensor, hard and soft", async () => {
    const { text } = await go(`
from machine import I2C, SoftI2C, Pin
i = I2C(0, sda=Pin(4), scl=Pin(5))
print(i.scan())
s = SoftI2C(sda=Pin(4), scl=Pin(5))
print(s.scan())
s.writeto(0x38, b"\\xac\\x33\\x00")
import time
time.sleep_ms(100)
d = s.readfrom(0x38, 7)
print(len(d), d[0] & 0x80, round((((d[3] & 15) << 16 | d[4] << 8 | d[5]) / 1048576) * 200 - 50))`, {
        parts: { aht: ["aht20", { temperature: 24 }] },
        wires: [["aht.VCC", "mcu.3V3"], ["aht.GND", "mcu.GND"], ["aht.SDA", "mcu.GP4"], ["aht.SCL", "mcu.GP5"]],
    });
    assert.match(text, /^\[56\]\n\[56\]\n7 0 2\d\n$/);
});

test("UART loops back, and garbles at the wrong rate", async () => {
    const { text } = await go(`
from machine import UART, Pin
import time
a = UART(0, baudrate=9600, tx=Pin(0), rx=Pin(1))
b = UART(1, baudrate=9600, tx=Pin(4), rx=Pin(5))
a.write("hello")
time.sleep_ms(20)
print(b.read())
a.write("x" * 300)
print(a.txdone())
a.flush()
time.sleep_ms(5)
print(b.any())
b.read()
b.init(baudrate=19200)
a.write("hello")
time.sleep_ms(20)
print(b.read() == b"hello")`, { wires: [["mcu.GP0", "mcu.GP5"]] });
    assert.equal(text, "b'hello'\nFalse\n256\nFalse\n");
});

test("the ultrasonic sensor answers with its distance", async () => {
    const { text } = await go(`
from machine import Pin, time_pulse_us
import time
trig = Pin(3, Pin.OUT, value=0)
echo = Pin(2, Pin.IN)
time.sleep_ms(50)
trig.value(1); time.sleep_us(10); trig.value(0)
print(round(time_pulse_us(echo, 1, 30000) * 0.0343 / 2))`, {
        parts: { us: ["hc-sr04", { distance: 40 }] },
        wires: [["us.VCC", "mcu.VBUS"], ["us.GND", "mcu.GND"], ["us.TRIG", "mcu.GP3"], ["us.ECHO", "mcu.GP2"]],
    });
    assert.match(text, /^(39|40|41)\n$/);
});

test("NeoPixels take their colours", async () => {
    const r = await go(`
from machine import Pin
from neopixel import NeoPixel
n = NeoPixel(Pin(16), 8)
n[0] = (255, 0, 0)
n[7] = (0, 16, 32)
n.write()`, {
        parts: { np: ["neopixel-strip", { count: 8 }] },
        wires: [["np.VCC", "mcu.VBUS"], ["np.GND", "mcu.GND"], ["np.DIN", "mcu.GP16"]],
    });
    const v = visual(r, "np");
    assert.equal(v?.leds?.[0], 0xff0000, JSON.stringify(v));
    assert.equal(v.leds[7], 0x001020);
});

test("a DS18B20 answers every reset of the driver", async () => {
    const { text } = await go(`
from machine import Pin
import _onewire
p = Pin(8, Pin.OPEN_DRAIN, Pin.PULL_UP, value=1)
print(sum(_onewire.reset(p) for i in range(50)))`, {
        parts: { s: ["ds18b20", { temp: 25, serial: "" }], r: ["resistor", { ohms: "4.7k" }] },
        wires: [["mcu.GP8", "s.DQ"], ["mcu.3V3", "s.VDD"], ["mcu.GND", "s.GND"], ["r.1", "s.DQ"], ["r.2", "mcu.3V3"]],
    });
    assert.equal(text, "50\n");
});
