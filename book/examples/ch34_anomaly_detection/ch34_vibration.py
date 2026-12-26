# ch34_vibration.py — 모터 속도를 바꿔 가며 엔코더 속도와 진동 특징을 출력한다
from machine import Pin, I2C
from array import array
import time
from mpu6050 import MPU6050
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO
from vibration import Vibration, N, features

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9         # 18장과 같은 배선
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400                       # 18.7절에서 잰 값으로 바꾼다
GEAR = 100                                  # 감속비 (판매처 표기)
SPEEDS = (0.5, 0.7, 0.9)                    # 듀티비
SETTLE_MS = 2000                            # 속도가 안정될 때까지 기다리는 시간

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4)
vib = Vibration(imu)
m = Motor(PWMA, AIN1, AIN2, STBY)
meter = SpeedMeter(EncoderPIO(ENC_A, ENC_B), COUNTS_PER_REV)
buf = array("h", bytes(2 * 3 * N))

print("듀티  rpm   모터축(Hz)  rms_x  rms_y  rms_z  low    crest  kurt  fpeak(Hz)  계산(ms)")
try:
    for duty in SPEEDS:
        m.speed(duty)
        time.sleep_ms(SETTLE_MS)
        for _ in range(3):
            meter.update()
            vib.read(buf, N)
            rpm = meter.update()            # 진동을 모은 1초 동안의 평균 속도
            t0 = time.ticks_ms()
            f = features(buf, N, vib.lsb)
            dt = time.ticks_diff(time.ticks_ms(), t0)
            print("{:.1f}  {:5.1f}  {:6.0f}     {:.3f}  {:.3f}  {:.3f}  {:.3f}  {:5.2f}  {:4.2f}  {:6.1f}  {:7d}".format(
                duty, rpm, rpm * GEAR / 60, *f[:7], dt))
finally:
    m.deinit()
