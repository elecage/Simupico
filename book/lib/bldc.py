# bldc.py — 보드의 /lib 폴더에 저장
"""홀 센서 BLDC 모터 구동 (49장).

Driver3PWM : 3상 하프브리지 드라이버(DRV8313 등)를 PWM 3개와 EN 1개로 구동한다.
HallSensor : 홀 센서 3개의 상태(1~6)를 읽고, 상태가 바뀐 횟수와 간격을 잰다.
HallBLDC   : 홀 상태가 바뀔 때마다 전압 벡터를 다음 방향으로 바꾼다(정류).
"""
from machine import Pin, PWM
import math
import time

CAL_PATH = "/bldc_cal.json"


class Driver3PWM:
    def __init__(self, pins, en_pin, freq=25_000):
        self.pwm = [PWM(Pin(p), freq=freq, duty_u16=32768) for p in pins]
        self.en = Pin(en_pin, Pin.OUT, value=0)

    def enable(self, on=True):
        self.en.value(1 if on else 0)

    @staticmethod
    def duties(theta, u):
        """전기각 theta(도) 방향으로 크기 u(0~1)의 전압 벡터를 만드는 세 상의 듀티(0~65535)."""
        out = []
        for k in range(3):
            s = math.sin(math.radians(theta - 120 * k))
            out.append(int(32768 + 32767 * u * s))          # 가운데(50%)를 기준으로 위아래
        return tuple(out)

    def write(self, d):
        self.pwm[0].duty_u16(d[0])
        self.pwm[1].duty_u16(d[1])
        self.pwm[2].duty_u16(d[2])

    def angle(self, theta, u):
        self.write(self.duties(theta, u))

    def step(self, n, u):
        """6스텝 n번(0~5): 한 상은 높게, 한 상은 낮게, 나머지 한 상은 가운데."""
        self.angle(60 * n, u)

    def idle(self):
        self.write((32768, 32768, 32768))                   # 세 상이 같은 전압: 전류 0


class HallSensor:
    VALID = (1, 2, 3, 4, 5, 6)

    def __init__(self, pins, pull=None):
        self.pins = [Pin(p, Pin.IN, pull) for p in pins]
        self.state = self.read()
        self.changes = 0                    # 상태가 바뀐 횟수 (방향은 HallBLDC가 판단)
        self.errors = 0                     # 0이나 7처럼 있을 수 없는 상태
        self.last_us = time.ticks_us()
        self.period_us = 0                  # 마지막 두 변화 사이의 시간
        self.callback = None                # 상태가 바뀔 때 부를 함수 (하드 IRQ 안)
        self._cb = self._irq                # 하드 IRQ에서 메모리를 새로 잡지 않게 미리 만든다
        for p in self.pins:
            p.irq(self._cb, Pin.IRQ_RISING | Pin.IRQ_FALLING, hard=True)

    def read(self):
        p = self.pins
        return p[0].value() | (p[1].value() << 1) | (p[2].value() << 2)

    def _irq(self, pin):
        s = self.read()
        if s == self.state:
            return                          # 잡음으로 같은 상태가 다시 읽힘
        if s == 0 or s == 7:
            self.errors += 1
            return
        now = time.ticks_us()
        self.period_us = time.ticks_diff(now, self.last_us)
        self.last_us = now
        self.state = s
        self.changes += 1
        if self.callback:
            self.callback(s)

    def stopped(self, timeout_us=200_000):
        return time.ticks_diff(time.ticks_us(), self.last_us) > timeout_us


class HallBLDC:
    def __init__(self, driver, hall, centers, pole_pairs):
        """centers: 홀 상태(1~6) → 그 구간 가운데의 전기각(도). 49.5절에서 잰다."""
        self.drv = driver
        self.hall = hall
        self.centers = centers
        self.pole_pairs = pole_pairs
        self.table = {}                     # 홀 상태 → 듀티 3개 (IRQ 안에서는 표만 찾는다)
        self.u = 0.0
        self.direction = 1
        self.count = 0                      # 방향을 붙인 홀 변화 수 (위치)
        self.pos = {st: i for i, st in enumerate(self._order())}   # 홀 상태 → 전기각 순서 0~5
        self.last = None
        hall.callback = self._commutate
        self.set(0.0)

    def _order(self):
        """전기각 순서대로 늘어놓은 홀 상태. 방향 판단에 쓴다."""
        return sorted(self.centers, key=lambda s: self.centers[s])

    def set(self, u, direction=None):
        """전압 크기 u(0~1)와 방향(+1, -1)을 정하고 정류 표를 다시 만든다."""
        if direction is not None:
            self.direction = 1 if direction >= 0 else -1
        self.u = min(max(u, 0.0), 1.0)
        lead = 90 * self.direction          # 회전자보다 90° 앞(뒤)에 전압 벡터를 둔다
        table = {}
        for s, c in self.centers.items():
            table[s] = Driver3PWM.duties(c + lead, self.u)
        self.table = table                  # 표를 통째로 바꿔 IRQ가 반쯤 바뀐 표를 읽지 않게 한다
        self._commutate(self.hall.read())

    def _commutate(self, s):
        """홀 상태 s에 맞는 전압 벡터를 건다. 하드 IRQ 안에서 불리므로 정수와 표만 쓴다."""
        p = self.pos.get(s)
        if p is not None and self.last is not None:
            step = (p - self.last) % 6
            if step == 1:
                self.count += 1             # 전기각이 커지는 방향으로 한 구간
            elif step == 5:
                self.count -= 1
        self.last = p
        d = self.table.get(s)
        if d is not None:
            self.drv.write(d)

    def rpm(self):
        """홀 한 구간(전기각 60°)의 시간으로 기계 회전수를 구한다."""
        h = self.hall
        if h.period_us <= 0 or h.stopped():
            return 0.0
        return 60_000_000 / (h.period_us * 6 * self.pole_pairs)

    def start(self):
        self.drv.enable(True)
        self._commutate(self.hall.read())

    def stop(self):
        self.drv.idle()
        self.drv.enable(False)


def load_cal(path=CAL_PATH):
    """49.5절에서 저장한 홀 상태별 전기각을 읽는다. 키는 정수로 바꾼다."""
    import json
    with open(path) as f:
        cal = json.load(f)
    return {int(k): v for k, v in cal["centers"].items()}
