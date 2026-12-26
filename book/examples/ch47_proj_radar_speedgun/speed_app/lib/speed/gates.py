# speed/gates.py — 빛 게이트 빔이 가려지는 순간을 µs 단위로 기록한다 (47.5절)
"""수신기 출력: 빔이 이어지면 1(풀업), 가려지면 0. 하강 에지에서 시각을 남긴다.

g = Gates(list(range(2, 10)), list(range(10, 18)), hard=True)   # 앞 면 GP2~9, 뒤 면 GP10~17
g.arm()                      # 모든 시각을 0으로
g.done()                     # 두 면 모두 가려졌는가
g.times                      # array: 빔마다 처음 가려진 time.ticks_us() (0 = 아직)
"""
from machine import Pin
from array import array
import time


class Gates:
    def __init__(self, pins_a, pins_b, hard=True):
        self.n_a = len(pins_a)
        self.times = array("l", [0] * (len(pins_a) + len(pins_b)))
        self.pins = []
        for k, p in enumerate(pins_a + pins_b):
            pin = Pin(p, Pin.IN, Pin.PULL_UP)
            pin.irq(self._handler(k), Pin.IRQ_FALLING, hard=hard)
            self.pins.append(pin)

    def _handler(self, k):
        times = self.times
        ticks = time.ticks_us

        def h(pin):                         # 하드 IRQ: 객체를 만들지 않고 배열 한 칸에 정수만 쓴다
            if times[k] == 0:
                t = ticks()
                times[k] = t if t else 1    # 0은 "아직"이라는 뜻이므로 피한다
        return h

    def arm(self):
        for i in range(len(self.times)):
            self.times[i] = 0

    def _any(self, a, b):                   # 1ms마다 부르므로 잘라 내기(새 배열)를 하지 않는다
        t = self.times
        for i in range(a, b):
            if t[i]:
                return True
        return False

    def hit_a(self):
        return self._any(0, self.n_a)

    def done(self):
        return self._any(0, self.n_a) and self._any(self.n_a, len(self.times))

    def blocked(self):
        """지금 가려진 빔 (설치할 때 정렬 확인용)."""
        return [k for k, p in enumerate(self.pins) if p.value() == 0]
