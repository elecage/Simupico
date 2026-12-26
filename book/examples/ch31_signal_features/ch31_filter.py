# ch31_filter.py — 2차 버터워스 IIR 필터로 손 떨림(고주파)과 중력(직류)을 걸러 낸다
from machine import Pin, I2C
import time
import iir
from mpu6050 import MPU6050
from sampler import Sampler

FS = 100
lp = iir.Biquad(iir.lowpass(5, FS))         # 5Hz 저역 통과: 떨림과 잡음을 줄인다
hp = iir.Biquad(iir.highpass(0.5, FS))      # 0.5Hz 고역 통과: 중력(1g)을 뺀다
print("저역 통과 계수", iir.lowpass(5, FS))

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=10, rate=FS)    # 0.1초마다 10개
first = True
s.start()
while True:
    buf = s.get()
    if buf is None:
        time.sleep_ms(2)
        continue
    for k in range(10):
        az = buf[k * 6 + 2] / imu.a_lsb
        if first:
            lp.reset(az)                    # 시작할 때 출렁이지 않게 상태를 맞춘다
            hp.reset(az)
            first = False
        y_lp, y_hp = lp(az), hp(az)
    print("원신호 {:6.3f}g  저역 {:6.3f}g  고역 {:6.3f}g".format(az, y_lp, y_hp))
