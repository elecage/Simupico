# ch49_hall_map.py — 전압 벡터를 천천히 돌려, 홀 상태마다 회전자의 전기각을 재서 파일에 저장한다
import json
import math
import time
from bldc import Driver3PWM, HallSensor, CAL_PATH

PWM_PINS = (10, 11, 12)
EN_PIN = 13
HALL_PINS = (18, 19, 20)
U = 0.2                              # 회전자를 끌고 갈 만큼만. 크면 모터가 뜨거워진다
STEP_DEG = 2                         # 한 번에 돌리는 전기각
TURNS = 2                            # 정방향, 역방향으로 각각 전기각 몇 바퀴

drv = Driver3PWM(PWM_PINS, EN_PIN)
hall = HallSensor(HALL_PINS)
acc = {}                             # 홀 상태 → [sin 합, cos 합, 개수]


def sweep(angles):
    for th in angles:
        drv.angle(th, U)
        time.sleep_ms(8)
        s = hall.read()
        a = acc.setdefault(s, [0.0, 0.0, 0])
        r = math.radians(th)
        a[0] += math.sin(r)          # 각도는 사인과 코사인으로 평균한다 (359°와 1°의 평균이 0°가 되게)
        a[1] += math.cos(r)
        a[2] += 1


try:
    drv.enable()
    drv.angle(0, U)
    time.sleep_ms(500)               # 처음 위치로 끌어온다
    sweep(range(0, 360 * TURNS, STEP_DEG))          # 정방향
    sweep(range(360 * TURNS, 0, -STEP_DEG))         # 역방향: 뒤처짐을 반대로 만들어 평균에서 지운다
finally:
    drv.idle()
    drv.enable(False)

bad = [s for s in acc if s not in HallSensor.VALID]
centers = {s: round(math.degrees(math.atan2(a[0], a[1]))) % 360
           for s, a in acc.items() if s in HallSensor.VALID}
for s in sorted(centers, key=lambda k: centers[k]):
    print(f"홀 상태 {s}: 전기각 {centers[s]:3d}°  ({acc[s][2]}회)")
if bad or len(centers) != 6:
    print("홀 상태가 6개가 아님:", sorted(acc), "→ 홀 배선, 풀업, 전원 확인")
else:
    with open(CAL_PATH, "w") as f:
        json.dump({"centers": centers}, f)
    print("저장:", CAL_PATH)
