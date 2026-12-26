# ch19_homing.py — 리밋 스위치(NC)로 원점을 찾고, 소프트웨어 한계 안에서만 움직인다
from machine import Pin
import time
from stepper import ULN2003Stepper

IN_PINS = (15, 14, 13, 12)
LIMIT_PIN = 19                       # 스위치 COM → GND(물리 핀 23), NC → GP19
STEPS_PER_REV = 4076
FAST, SLOW = 600, 150                # 원점 찾기 속도 (스텝/초)
BACKOFF = 200                        # 스위치에서 물러나는 거리
SOFT_MIN, SOFT_MAX = 50, STEPS_PER_REV // 2   # 원점 복귀 뒤 움직일 수 있는 범위

limit = Pin(LIMIT_PIN, Pin.IN, Pin.PULL_UP)
m = ULN2003Stepper(IN_PINS, half=True, max_speed=FAST, accel=1500)


def pressed():
    return limit.value() == 1        # NC 접점: 평소 0, 눌리거나 선이 끊기면 1


def seek(speed, direction, want_pressed, max_steps):
    """스위치 상태가 want_pressed가 될 때까지 한 방향으로 간다. 찾으면 True."""
    m.max_speed = speed
    m.move(direction * max_steps)
    while m.run():
        if pressed() == want_pressed:
            m.target = m.pos                         # 그 자리에서 멈춘다 (감속 없이)
            m.v = 0.0
            return True
    return False


def home():
    if pressed():                                    # 이미 눌려 있으면 먼저 빠져나온다
        seek(SLOW, +1, False, BACKOFF * 4)
    if not seek(FAST, -1, True, STEPS_PER_REV * 2):   # ① 빠르게 스위치 쪽으로
        raise RuntimeError("스위치를 찾지 못함: 배선이나 스위치 위치 확인")
    m.max_speed = SLOW                               # ② 물러난다
    m.move(BACKOFF)
    m.run_to_end()
    seek(SLOW, -1, True, BACKOFF * 2)                # ③ 천천히 다시 다가간다
    m.pos = m.target = 0                         # ④ 여기가 0
    m.max_speed = FAST


def move_safe(target):
    target = min(max(target, SOFT_MIN), SOFT_MAX)    # 소프트웨어 한계
    m.move_to(target)
    while m.run():
        if pressed():                                # 원점 복귀 뒤에 스위치가 눌리면 이상
            m.release()
            raise RuntimeError("움직이는 중 리밋 스위치 동작")
    return target


try:
    home()
    print("원점 복귀 완료")
    for t in (1000, 3000, 500, -100):
        print("목표", t, "→ 이동", move_safe(t))
        time.sleep(0.5)
finally:
    m.release()
