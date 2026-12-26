# line/sensors.py — 빛 센서(빔이 가려지면 0)의 에지 시각을 하드 IRQ로 남긴다 (48.2절)
"""인터럽트에서는 시각과 (센서 번호, 레벨)만 원형 배열에 쓴다. 위치 계산은 메인 프로그램이 한다.

s = Sensors([GP_S1, GP_S2, GP_S3])
for t_us, idx, blocked in s.poll(): ...      # 쌓인 에지를 순서대로 꺼낸다
"""
from machine import Pin
from array import array
import time

N = 128                                     # 2의 거듭제곱. 메인이 몇 초 멈춰도(MQTT 다시 연결) 넘치지 않게


class Sensors:
    def __init__(self, pins):
        self.pins = [Pin(p, Pin.IN, Pin.PULL_UP) for p in pins]
        self.T = array("i", [0] * N)
        self.C = array("i", [0] * N)        # 센서 번호 × 2 + (1: 가려짐, 0: 열림)
        self.W = array("i", [0, 0])         # [쓴 개수, 읽은 개수]
        self.lost = 0
        for k, p in enumerate(self.pins):
            p.irq(self._handler(k), Pin.IRQ_FALLING | Pin.IRQ_RISING, hard=True)

    def _handler(self, k):
        T, C, W = self.T, self.C, self.W
        ticks = time.ticks_us

        def h(pin):                         # 하드 IRQ: 배열 칸에 정수만 쓴다 (7장)
            w = W[0]
            j = w & (N - 1)
            T[j] = ticks()
            C[j] = k * 2 + (1 - pin.value())
            W[0] = (w + 1) & 0xFFFFFF
        return h

    def blocked(self):
        """지금 가려진 센서 번호들 (설치할 때 확인용)."""
        return [k for k, p in enumerate(self.pins) if p.value() == 0]

    def poll(self):
        out = []
        w = self.W[0]
        r = self.W[1]
        n = (w - r) & 0xFFFFFF
        if n > N:                           # 메인이 늦어 덮어썼다
            self.lost += n - N
            r = (w - N) & 0xFFFFFF
            n = N
        for i in range(n):
            j = (r + i) & (N - 1)
            out.append((self.T[j], self.C[j] >> 1, self.C[j] & 1))
        self.W[1] = w
        return out
