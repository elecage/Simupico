// node --test "tests/*.test.mjs"
import test from "node:test";
import assert from "node:assert/strict";
import { run } from "./headless.mjs";

const go = async (src, seconds = 10) => {
    const r = await run({ "/main.py": src }, { seconds });
    assert.equal(r.failure, undefined);
    return { ...r, text: r.out.split("MicroPython v1.29.0")[0].replaceAll("\r\n", "\n") };
};

test("names itself like the board", async () => {
    const { text } = await go("import sys, machine\nprint(sys.platform, sys.implementation._machine, machine.freq())");
    assert.equal(text, "rp2 Raspberry Pi Pico 2 W with RP2350 150000000\n");
});

test("sleep, timer and LED share one clock", async () => {
    const { text, host } = await go(`
from machine import Pin, Timer
import time
led = Pin("LED", Pin.OUT)
n = 0
def tick(t):
    global n
    n += 1
    led.toggle()
t = Timer(period=100, callback=tick)
a = time.ticks_ms()
time.sleep(1)
t.deinit()
print(n, time.ticks_diff(time.ticks_ms(), a))`);
    assert.equal(text, "10 1000\n");
    assert.equal(host.leds.length, 10);
    assert.ok(Math.abs(host.leds[1][0] - host.leds[0][0] - 100) < 0.1);
});

test("keeps live objects through many collections", async () => {
    const { text } = await go(`
x = [str(i) for i in range(5000)]
for k in range(2000):
    y = [bytearray(1500) for _ in range(20)]
print(all(x[i] == str(i) for i in range(5000)), len(y))`, 60);
    assert.equal(text, "True 20\n");
});

test("pulls, pin interrupts and open drain", async () => {
    const { text } = await go(`
from machine import Pin
import time
a = Pin(2, Pin.IN, Pin.PULL_UP)
print(a.value())
log = []
a.irq(lambda p: log.append(p.value()), Pin.IRQ_FALLING | Pin.IRQ_RISING)
a.init(Pin.IN, Pin.PULL_DOWN)
time.sleep_ms(1)
a.init(Pin.IN, Pin.PULL_UP)
time.sleep_ms(1)
print(log)`);
    assert.equal(text, "1\n[0, 1]\n");
});

test("errors read as on the board", async () => {
    const { text } = await go(`
from machine import I2C, UART, Pin
print(I2C(0, sda=Pin(4), scl=Pin(5)).scan())
print(UART(1, baudrate=9600, tx=Pin(4), rx=Pin(5)))
I2C(0, sda=Pin(4), scl=Pin(5)).readfrom(0x68, 1)`);
    assert.match(text, /^\[\]\nUART\(1, baudrate=9600, bits=8, parity=None, stop=1, tx=4, rx=5, /);
    assert.match(text, /OSError: \[Errno 5\] EIO\n$/);
});

test("the watchdog resets the board", async () => {
    const { end } = await go("from machine import WDT\nimport time\nWDT(timeout=2000)\ntime.sleep(5)");
    assert.equal(end, "reboot 3");
});

test("files survive in flash", async () => {
    const { text } = await go(`
import os
os.mkdir("/d")
with open("/d/a.txt", "w") as f:
    f.write("가나다")
print(open("/d/a.txt").read(), sorted(os.listdir("/")))`);
    assert.equal(text, "가나다 ['d', 'main.py']\n");
});

test("SystemExit ends the program at the prompt", async () => {
    const { text, end } = await go("print(1)\nraise SystemExit");
    assert.equal(text, "1\n");
    assert.equal(end, "prompt");
});

test("loops inside C take time too", async () => {
    const { text } = await go("import time\nt = time.ticks_us()\nsum(range(2000))\nprint(time.ticks_diff(time.ticks_us(), t) > 100)");
    assert.equal(text, "True\n");
});
