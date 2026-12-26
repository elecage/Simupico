# ch44_basic.py — 17장의 SmoothServo를 관절마다 하나씩 써서 자세 사이를 움직인다 (기본 예제)
# 관절마다 속도가 다르고 따로 도착한다. carry → reach에서 집게 끝을 지켜본다
import time
from servo import load_cal                      # 17장
from smooth_servo import SmoothServo            # 17장

# 이름, GPIO, 영점(서보 각도), 방향, 최고 속도(°/s)
JOINTS = (("base", 10, 90, 1, 90), ("shoulder", 11, 90, 1, 90),
          ("elbow", 12, 90, 1, 45), ("grip", 13, 20, 1, 90))       # 팔꿈치는 흔들리지 않게 천천히
POSES = {"home": (0, 60, 20, 40), "carry": (0, 60, 80, 5), "reach": (0, 5, 0, 40)}
PLAN = ("home", "carry", "reach", "home")

servos = []
for name, pin, zero, sign, speed in JOINTS:
    lo, hi, deg = load_cal(name)
    i = len(servos)
    servos.append(SmoothServo(pin, lo, hi, deg, speed=speed, accel=180,
                              start=zero + sign * POSES["home"][i]))
    time.sleep_ms(300)                          # 한 관절씩 켠다 (17.7절)


def go(pose):
    for sv, (name, pin, zero, sign, speed), v in zip(servos, JOINTS, pose):
        sv.move_to(zero + sign * v)             # 관절마다 따로 출발한다
    t0 = time.ticks_ms()
    while any(sv.busy() for sv in servos):
        for sv in servos:
            sv.update()
        time.sleep_ms(20)
    print("도착 {}ms".format(time.ticks_diff(time.ticks_ms(), t0)))


try:
    for name in PLAN:
        print("→", name)
        go(POSES[name])
        time.sleep(1)
finally:
    for sv in servos:
        sv.relax()
