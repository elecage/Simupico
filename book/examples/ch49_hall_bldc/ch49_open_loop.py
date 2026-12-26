# ch49_open_loop.py — 홀 센서를 쓰지 않고 6스텝을 차례로 걸어 BLDC를 돌리며 홀 상태를 본다
import time
from bldc import Driver3PWM, HallSensor

PWM_PINS = (10, 11, 12)              # 드라이버 IN1, IN2, IN3
EN_PIN = 13
HALL_PINS = (18, 19, 20)             # 홀 HA, HB, HC
U = 0.15                             # 전압 크기 (모터 전원의 15%). 처음에는 작게
STEP_MS = 100                        # 6스텝 한 칸을 유지하는 시간

drv = Driver3PWM(PWM_PINS, EN_PIN)
hall = HallSensor(HALL_PINS)

try:
    drv.enable()
    for n in range(36):              # 6스텝 × 6 = 전기각 6바퀴
        drv.step(n % 6, U)
        time.sleep_ms(STEP_MS)
        print(f"스텝 {n % 6}  홀 상태 {hall.read()}  홀 변화 {hall.changes}")
finally:
    drv.idle()                       # 세 상을 같은 전압으로 두어 전류를 끊는다
    drv.enable(False)
