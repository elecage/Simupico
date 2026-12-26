# ch17_two_servos.py — 서보 2대를 차례로 켜고, 가변저항을 따라 부드럽게 움직인다
from machine import Pin, ADC
import json
import time
from servo import load_cal
from smooth_servo import SmoothServo
from filters import read_average

SG90_PIN = 4
MG996R_PIN = 5
POT_PIN = 26
STATE = "/servo_pos.json"        # 마지막 각도를 저장할 파일
DEADBAND = 1.5                   # 이보다 작은 목표 변화는 무시 (°)

# 1) 지난번에 멈춘 각도를 읽는다. 없으면 범위의 가운데에서 시작
try:
    with open(STATE) as f:
        start = json.load(f)
except (OSError, ValueError):
    start = [None, None]

pot = ADC(Pin(POT_PIN))
servos = []
# 2) 한 대씩 켠다. 동시에 켜면 두 서보의 기동 전류가 겹친다
for pin_no, name, pos in ((SG90_PIN, "sg90", start[0]), (MG996R_PIN, "mg996r", start[1])):
    lo, hi, deg = load_cal(name)
    if pos is None:
        pos = deg // 2
    servos.append(SmoothServo(pin_no, lo, hi, deg, speed=90, accel=180, start=pos))
    print(name, "켜짐", pos, "°")
    time.sleep_ms(500)

span = min(sv.max_angle for sv in servos)       # 두 서보가 함께 쓸 수 있는 각도
target = None
try:
    while True:
        want = span * read_average(pot, 16) / 65535
        if target is None or abs(want - target) > DEADBAND:   # 잡음으로 목표가 흔들리지 않게
            target = want
            servos[0].move_to(target)            # SG90은 가변저항 방향
            servos[1].move_to(span - target)      # MG996R은 반대 방향
        for sv in servos:
            sv.update()
        time.sleep_ms(20)
finally:
    with open(STATE, "w") as f:                  # 3) 멈춘 각도를 저장
        json.dump([round(sv.pos) for sv in servos], f)
    for sv in servos:
        sv.relax()
