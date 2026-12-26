# stepper.py — 보드의 /lib 폴더에 저장
"""스테핑 모터 제어 (19장). 사다리꼴 가감속으로 목표 스텝까지 움직인다.

Stepper        : 움직임 계획(속도, 가속도, 위치). run()을 쉬지 않고 부른다.
ULN2003Stepper : 28BYJ-48 + ULN2003 (유니폴라, 코일 4개를 직접 켠다) (19.2절)
StepDirStepper : A4988, DRV8825처럼 STEP/DIR 핀으로 구동하는 드라이버 (19.3절)
"""
from machine import Pin
import math
import time

HALF_STEP = ((1, 0, 0, 0), (1, 1, 0, 0), (0, 1, 0, 0), (0, 1, 1, 0),
             (0, 0, 1, 0), (0, 0, 1, 1), (0, 0, 0, 1), (1, 0, 0, 1))
FULL_STEP = ((1, 1, 0, 0), (0, 1, 1, 0), (0, 0, 1, 1), (1, 0, 0, 1))


class Stepper:
    def __init__(self, max_speed=500, accel=1000):
        self.max_speed = max_speed          # 최고 속도 (스텝/초)
        self.accel = accel                  # 가속도 (스텝/초²)
        self.pos = 0                        # 현재 위치 (스텝)
        self.target = 0
        self.v = 0.0                        # 현재 속도 (스텝/초, 부호 = 방향)
        self.next_us = time.ticks_us()

    def move_to(self, target):
        self.target = int(target)

    def move(self, steps):
        self.target += int(steps)

    def busy(self):
        return self.pos != self.target or self.v != 0

    def run(self):
        """쉬지 않고 부른다. 스텝을 낼 시각이 되었으면 한 스텝 움직인다. 움직이는 중이면 True."""
        if not self.busy():
            return False
        now = time.ticks_us()
        if time.ticks_diff(now, self.next_us) < 0:
            return True                     # 아직 다음 스텝 시각이 아니다
        dist = self.target - self.pos
        if dist == 0 and abs(self.v) <= math.sqrt(2 * self.accel):
            self.v = 0.0                    # 도착
            return False
        direction = 1 if dist > 0 else -1
        v2 = self.v * self.v
        stop_steps = v2 / (2 * self.accel)  # 지금 속도로 멈추는 데 필요한 스텝 수
        # 한 스텝마다 속도² 를 2a씩 바꾼다 (등가속 운동: v² = v0² + 2as)
        if self.v * direction < 0 or abs(dist) <= stop_steps:
            v2 = v2 - 2 * self.accel                     # 감속
            if v2 < self.accel:                          # 계산 오차로 남은 아주 작은 속도는 0으로
                v2 = 0.0
        else:
            v2 = min(v2 + 2 * self.accel, self.max_speed ** 2)   # 가속 또는 등속
        speed = math.sqrt(v2)
        if speed == 0:
            self.v = 0.0
            return True                     # 반대 방향으로 가야 하면 다음 호출에서 다시 출발
        step_dir = 1 if self.v > 0 else -1 if self.v < 0 else direction
        self.v = speed * step_dir
        self._step(step_dir)
        self.pos += step_dir
        self.next_us = time.ticks_add(now, int(1_000_000 / speed))
        return True

    def run_to_end(self):
        """목표에 도착할 때까지 기다린다."""
        while self.run():
            pass

    def _step(self, direction):
        raise NotImplementedError


class ULN2003Stepper(Stepper):
    def __init__(self, pins, half=True, max_speed=500, accel=1000):
        super().__init__(max_speed, accel)
        self.coils = [Pin(p, Pin.OUT, value=0) for p in pins]   # IN1, IN2, IN3, IN4
        self.seq = HALF_STEP if half else FULL_STEP
        self.i = 0

    def _step(self, direction):
        self.i = (self.i + direction) % len(self.seq)
        for coil, v in zip(self.coils, self.seq[self.i]):
            coil.value(v)

    def release(self):
        """코일을 모두 끈다. 발열은 줄지만 유지 토크도 없어진다."""
        for coil in self.coils:
            coil.value(0)


class StepDirStepper(Stepper):
    def __init__(self, step_pin, dir_pin, en_pin=None, max_speed=1000, accel=2000):
        super().__init__(max_speed, accel)
        self.step_pin = Pin(step_pin, Pin.OUT, value=0)
        self.dir_pin = Pin(dir_pin, Pin.OUT, value=0)
        self.en = Pin(en_pin, Pin.OUT, value=1) if en_pin is not None else None   # EN은 LOW일 때 켜짐

    def enable(self, on=True):
        if self.en is not None:
            self.en.value(0 if on else 1)

    def _step(self, direction):
        self.dir_pin.value(1 if direction > 0 else 0)
        self.step_pin.value(1)
        time.sleep_us(2)                    # STEP HIGH 최소 1µs (A4988), 1.9µs (DRV8825)
        self.step_pin.value(0)
