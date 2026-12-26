# ch19_microstep.py — 마이크로스텝 설정을 바꿔 가며 한 바퀴씩 돌리고 소리와 떨림을 비교한다
from machine import Pin
import time
from stepper import StepDirStepper

EN, MS1, MS2, MS3, STEP, DIR = 11, 10, 9, 8, 7, 6   # 모듈 핀 순서대로 피코 GP11~GP6에 (그림 19-9)
FULL_STEPS = 200
RPS = 1.0                            # 초당 회전수 (모든 설정에서 같게)

# (분할, MS1, MS2, MS3) — A4988 데이터시트의 표
MODES = ((1, 0, 0, 0), (2, 1, 0, 0), (4, 0, 1, 0), (8, 1, 1, 0), (16, 1, 1, 1))

ms = [Pin(p, Pin.OUT, value=0) for p in (MS1, MS2, MS3)]
m = StepDirStepper(STEP, DIR, EN)

try:
    m.enable()
    for div, a, b, c in MODES:
        for pin, v in zip(ms, (a, b, c)):
            pin.value(v)
        steps = FULL_STEPS * div
        m.max_speed = steps * RPS       # 1회전/초에 해당하는 스텝 속도
        m.accel = m.max_speed * 2
        m.pos = m.target = 0
        start = time.ticks_ms()
        m.move_to(steps)
        m.run_to_end()
        print(f"1/{div:<2d} 스텝: {steps:5d}스텝, {time.ticks_diff(time.ticks_ms(), start)} ms")
        time.sleep(1)
finally:
    m.enable(False)
