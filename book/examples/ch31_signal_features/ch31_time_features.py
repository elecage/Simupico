# ch31_time_features.py — 2초 창 하나의 시간 영역 특징을 축마다 계산한다
from machine import Pin, I2C
import time
import features
from mpu6050 import MPU6050
from sampler import Sampler

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=200, rate=100)

while True:
    input("Enter를 누르면 2초 동안 기록합니다 ")
    s.start()
    buf = None
    while buf is None:
        time.sleep_ms(10)
        buf = s.get()
    s.stop()
    ch = features.channels(buf, 200, imu.a_lsb, imu.g_lsb)
    print("축     평균    표준편차  피크대피크  영교차율")
    for name, x in zip(features.AXES, ch):
        print("{}  {:8.2f}  {:8.2f}  {:9.2f}  {:7.3f}".format(name, *features.time_features(x)))
    a = features.magnitude(ch[0], ch[1], ch[2])
    print("|a|  {:8.2f}  {:8.2f}  {:9.2f}".format(*features.time_features(a)[:3]))
