// PIO, DMA and the second core: what programs measure with them.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { run } from "./headless.mjs";

const book = (f) => fs.readFileSync(new URL(`../book/examples/${f}`, import.meta.url), "utf8");
const py = async (code, { lib = {}, ...options } = {}) => {
    const r = await run({ ...lib, "/main.py": code }, options);
    assert.equal(r.failure, undefined);
    return r.out.replaceAll("\r\n", "\n");
};

test("a state machine's square wave has the length its clock gives", async () => {
    // 64 cycles at 64 kHz: 1 kHz, High for 24 of the 64.
    const out = await py(`
import rp2, machine
from machine import Pin
@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)
def wave():
    wrap_target()
    set(pins, 1) [23]
    set(pins, 0) [31]
    nop() [7]
    wrap()
sm = rp2.StateMachine(0, wave, freq=64000, set_base=Pin(2))
sm.active(1)
probe = Pin(3, Pin.IN)
print([machine.time_pulse_us(probe, k) for k in (1, 0, 1, 0)][2:])
`, { wires: [["mcu.GP2", "mcu.GP3"]] });
    const [high, low] = JSON.parse(out.split("\n")[0]);
    assert.ok(Math.abs(high - 375) <= 2 && Math.abs(low - 625) <= 2, out);
});

test("bytes go through a PIO transmitter and a PIO receiver", async () => {
    const out = await py(book("ch20_pio/ch20_uart_loopback.py"), { lib: { "/lib/pio_uart.py": fs.readFileSync(new URL(`../book/lib/pio_uart.py`, import.meta.url)) }, wires: [["mcu.GP2", "mcu.GP5"], ["mcu.GP3", "mcu.GP4"]] });
    assert.match(out, /20번 중 20번 일치, 정지 비트 오류 0/);
});

// A logic analyser: 4096 samples a microsecond apart of a 1 kHz PWM.
const analyser = (move) => `
import rp2, machine, time, uctypes
from machine import Pin, PWM, mem32
@rp2.asm_pio(in_shiftdir=rp2.PIO.SHIFT_RIGHT, autopush=True, push_thresh=32, fifo_join=rp2.PIO.JOIN_RX)
def la():
    wrap_target()
    in_(pins, 8)
    wrap()
pwm = PWM(Pin(15), freq=1000, duty_u16=19660)
Pin(3, Pin.IN)
buf = bytearray(4096)
mem32[0x50200008] = 15
sm = rp2.StateMachine(0, la, freq=1_000_000, in_base=Pin(2))
${move}
rises = [i for i in range(1, 4096) if buf[i] & 2 and not buf[i - 1] & 2]
print(rises[2] - rises[1], mem32[0x50200008] & 1)
`;
const dma = `
d = rp2.DMA()
d.config(read=sm, write=buf, count=1024, ctrl=d.pack_ctrl(size=2, inc_read=False, treq_sel=4), trigger=True)
sm.active(1)
while d.active(): pass
sm.active(0)
`;
const cpu = `
sm.active(1)
for i in range(0, 4096, 4):
    w = sm.get()
    buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = w & 255, w >> 8 & 255, w >> 16 & 255, w >> 24
sm.active(0)
`;

test("DMA keeps up with a megasample a second, a loop does not", async () => {
    const wires = [["mcu.GP15", "mcu.GP3"]];
    const [fast, slow] = await Promise.all([py(analyser(dma), { wires }), py(analyser(cpu), { wires })]);
    assert.match(fast, /^1000 0\n/);
    assert.match(slow, /^\d{3} 1\n/, "the FIFO was full and samples are missing");
});

test("DMA paced by what is not there is refused, not left waiting", async () => {
    const out = await py(`
import rp2
d = rp2.DMA()
d.config(read=bytearray(4), write=bytearray(4), count=1, ctrl=d.pack_ctrl(size=2, treq_sel=30), trigger=True)
`);
    assert.match(out, /NotImplementedError: simulator: DMA paced by request 30/);
});

test("two cores lose counts without a lock and none with one", async () => {
    const out = await py(book("ch21_concurrency/ch21_race.py"), { seconds: 9 });
    const [, lost] = /락 없음: .*잃어버린 수 (\d+)/.exec(out);
    assert.ok(Number(lost) > 1000, out);
    assert.match(out, /락 사용: 기대값 200000, 실제 200000, 잃어버린 수 0/);
});

test("what a person starts while the program only waits reaches the pins", async () => {
    const out = await py(`
import time
from machine import Pin
seen = []
a, b = (Pin(p, Pin.IN, Pin.PULL_UP) for p in (2, 10))
for p in (a, b):
    p.irq(lambda p: seen.append(time.ticks_us()), Pin.IRQ_FALLING)
time.sleep(2)
print(seen[1] - seen[0], len(seen))
`, {
        seconds: 4,
        parts: { gun: ["speed-gun", { ball: 50, angle: 0 }] },
        wires: [["gun.VCC", "mcu.3V3"], ["gun.GND", "mcu.GND"], ["gun.EN", "mcu.GND"], ["gun.A1", "mcu.GP2"], ["gun.B1", "mcu.GP10"]],
        script: [{ at: 1000, do: (h) => h.board.press("gun:ball", true) }],
    });
    const [us, n] = out.split("\n")[0].split(" ").map(Number);
    assert.equal(n, 2);
    assert.ok(Math.abs(us - 6000) < 60, out);
});
