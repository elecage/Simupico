# ch18_speed_curve.py — 듀티비에 따른 회전 속도를 표로 만든다 (데드 존과 비선형성 확인)
import time
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400

m = Motor(PWMA, AIN1, AIN2, STBY)
enc = EncoderPIO(ENC_A, ENC_B)
meter = SpeedMeter(enc, COUNTS_PER_REV)

print("듀티비(%)  속도(rpm)")
try:
    for pct in range(0, 101, 5):
        m.speed(pct / 100)
        time.sleep_ms(800)               # 속도가 안정될 때까지
        meter.update()
        time.sleep_ms(500)
        print(f"{pct:7d}  {meter.update():9.1f}")
finally:
    m.deinit()
    enc.deinit()
