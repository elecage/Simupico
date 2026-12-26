# ch19_uln_basic.py — 하프 스텝 순서로 28BYJ-48을 한 바퀴 돌리고 되돌린다
from machine import Pin
import time

IN_PINS = (15, 14, 13, 12)           # ULN2003 IN1, IN2, IN3, IN4
STEP_MS = 2                          # 스텝 사이 시간
STEPS = 4096                         # 공칭 1회전 (하프 스텝)

SEQ = ((1, 0, 0, 0), (1, 1, 0, 0), (0, 1, 0, 0), (0, 1, 1, 0),
       (0, 0, 1, 0), (0, 0, 1, 1), (0, 0, 0, 1), (1, 0, 0, 1))

coils = [Pin(p, Pin.OUT, value=0) for p in IN_PINS]


def step(i):
    for coil, v in zip(coils, SEQ[i % 8]):
        coil.value(v)


try:
    for direction in (1, -1):
        start = time.ticks_ms()
        for n in range(STEPS):
            step(n * direction)
            time.sleep_ms(STEP_MS)
        print(f"{'정방향' if direction > 0 else '역방향'} {STEPS}스텝: {time.ticks_diff(time.ticks_ms(), start) / 1000:.1f}초")
        time.sleep(1)
finally:
    for coil in coils:
        coil.value(0)                # 코일을 꺼서 발열을 막는다
