# encoder.py — 보드의 /lib 폴더에 저장
"""증분형 엔코더를 핀 인터럽트로 읽는다 (18.7절). A상, B상 2선.

mode=1: A 상승 에지만 센다 (1체배)
mode=2: A의 상승·하강 에지를 센다 (2체배)
mode=4: A, B의 모든 에지를 센다 (4체배)
SpeedMeter: 엔코더 값의 변화로 회전 속도(rpm)를 잰다 (18.9절)
"""
from machine import Pin
import micropython
import time

# (이전 상태 << 2 | 새 상태) → 변화량. 상태 = A << 1 | B
# 정방향 순서: 00 → 10 → 11 → 01 → 00 (A가 B보다 먼저 바뀜)
_TABLE = (0, -1, +1, 0,
          +1, 0, 0, -1,
          -1, 0, 0, +1,
          0, +1, -1, 0)


class Encoder:
    def __init__(self, pin_a, pin_b, mode=4, pull=Pin.PULL_UP):
        self.a = Pin(pin_a, Pin.IN, pull)
        self.b = Pin(pin_b, Pin.IN, pull)
        self.mode = mode
        self.count = 0
        self.errors = 0                   # 두 상이 한꺼번에 바뀐 횟수 (놓친 에지)
        self.state = self.a.value() << 1 | self.b.value()
        both = Pin.IRQ_RISING | Pin.IRQ_FALLING
        if mode == 1:
            self.a.irq(self._x1, Pin.IRQ_RISING, hard=True)
        elif mode == 2:
            self.a.irq(self._x2, both, hard=True)
        else:
            self.a.irq(self._x4, both, hard=True)
            self.b.irq(self._x4, both, hard=True)

    @micropython.native
    def _x1(self, pin):
        # A 상승 순간에 B가 0이면 정방향
        self.count += -1 if self.b.value() else 1

    @micropython.native
    def _x2(self, pin):
        # A가 바뀐 뒤의 A와 B가 다르면 정방향
        self.count += 1 if self.a.value() != self.b.value() else -1

    @micropython.native
    def _x4(self, pin):
        new = self.a.value() << 1 | self.b.value()
        d = _TABLE[self.state << 2 | new]
        if d == 0 and new != self.state:
            self.errors += 1
        self.count += d
        self.state = new

    def read(self):
        return self.count

    def reset(self, value=0):
        self.count = value


class SpeedMeter:
    """update()를 일정한 간격으로 부르면, 그동안 늘어난 카운트로 rpm을 계산한다.
    Encoder, EncoderPIO처럼 read()가 있는 객체면 무엇이든 쓸 수 있다."""

    def __init__(self, enc, counts_per_rev):
        self.enc = enc
        self.cpr = counts_per_rev          # 출력축 1회전당 카운트 (18.7절에서 잰 값)
        self.last = enc.read()
        self.t = time.ticks_us()
        self.rpm = 0.0

    def update(self):
        now = time.ticks_us()
        c = self.enc.read()
        dt = time.ticks_diff(now, self.t) / 1_000_000
        if dt > 0:
            self.rpm = (c - self.last) / self.cpr / dt * 60
        self.last = c
        self.t = now
        return self.rpm
