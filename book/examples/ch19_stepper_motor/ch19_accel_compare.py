# ch19_accel_compare.py — 같은 최고 속도를 가감속 없이, 가감속으로 내 보고 탈조를 비교한다 (1/8 스텝)
from machine import Pin
import time
from stepper import StepDirStepper

EN, MS1, MS2, MS3, STEP, DIR = 11, 10, 9, 8, 7, 6   # 모듈 핀 순서대로 피코 GP11~GP6에 (그림 19-9)
STEPS_PER_REV = 1600                 # 200 × 8
SPEED = 3 * STEPS_PER_REV            # 3회전/초

for p, v in zip((MS1, MS2, MS3), (1, 1, 0)):   # 1/8 스텝
    Pin(p, Pin.OUT, value=v)
m = StepDirStepper(STEP, DIR, EN)

try:
    m.enable()
    for name, accel in (("가감속 없음", 10_000_000), ("가감속", 6000)):
        input(f"{name}: 축에 표시를 맞추고 Enter: ")
        m.max_speed = SPEED
        m.accel = accel                 # 매우 큰 가속도 = 처음부터 최고 속도
        m.move(STEPS_PER_REV * 5)           # 5바퀴 갔다가
        m.run_to_end()
        m.move(-STEPS_PER_REV * 5)          # 5바퀴 돌아온다
        m.run_to_end()
        print("  표시가 처음 자리로 돌아왔는지 확인하세요 (어긋났으면 탈조)")
finally:
    m.enable(False)
