# ch18_deadzone.py — 듀티비를 조금씩 올려 모터가 돌기 시작하는 값을 찾는다
import time
from motor import Motor

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=0.0)     # 보정 없이

try:
    for i in range(0, 51):
        duty = i / 100                               # 0~50%를 1%씩
        m.speed(duty)
        print(f"듀티비 {duty * 100:3.0f}%")
        time.sleep_ms(400)
finally:
    m.deinit()
