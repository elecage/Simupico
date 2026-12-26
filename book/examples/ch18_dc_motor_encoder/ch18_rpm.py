# ch18_rpm.py — 정해진 시간 동안 늘어난 카운트로 회전 속도(rpm)를 잰다 (Thonny 플로터용)
import time
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400          # 2체배 기준 출력축 1회전당 카운트 (18.7절에서 잰 값으로 바꾼다)
PERIOD_MS = 100                # 속도를 계산하는 간격

m = Motor(PWMA, AIN1, AIN2, STBY)
enc = EncoderPIO(ENC_A, ENC_B)
meter = SpeedMeter(enc, COUNTS_PER_REV)

try:
    for duty in (0.3, 0.6, 1.0, -0.6, 0):
        m.speed(duty)
        end = time.ticks_add(time.ticks_ms(), 2000)
        while time.ticks_diff(end, time.ticks_ms()) > 0:
            time.sleep_ms(PERIOD_MS)
            rpm = meter.update()
            print(f"듀티비:{duty * 100:.0f} rpm:{rpm:.1f}")
finally:
    m.deinit()
    enc.deinit()
