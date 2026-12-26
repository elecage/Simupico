# ch18_pwm_freq.py — 같은 듀티비로 PWM 주파수만 바꿔 모터 소리와 회전을 비교한다
import time
from motor import Motor

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9

m = Motor(PWMA, AIN1, AIN2, STBY)

try:
    for freq in (200, 1_000, 5_000, 20_000):
        m.pwm.freq(freq)
        m.speed(0.4)                   # 듀티비 40%
        print(f"{freq:6d} Hz, 듀티비 40% — 소리와 속도를 비교하세요")
        time.sleep(3)
finally:
    m.deinit()
