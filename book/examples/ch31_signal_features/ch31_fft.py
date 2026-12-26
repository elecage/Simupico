# ch31_fft.py — 고속 푸리에 변환(FFT)으로 같은 계산을 하고, 손 동작의 스펙트럼을 본다
from machine import Pin, I2C
import math
import time
from array import array
import features
from mpu6050 import MPU6050
from sampler import Sampler

N, FS = 256, 100
re = array("f", [math.sin(2 * math.pi * 5 * k / FS) for k in range(N)])
im = array("f", [0.0] * N)
t0 = time.ticks_ms()
features.fft(re, im)
print("FFT {}개: {}ms".format(N, time.ticks_diff(time.ticks_ms(), t0)))

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=200, rate=FS)
input("Enter를 누르고 2초 동안 좌우로 흔드세요 ")
s.start()
buf = None
while buf is None:
    time.sleep_ms(10)
    buf = s.get()
s.stop()
ch = features.channels(buf, 200, imu.a_lsb, imu.g_lsb)
sp = features.spectrum(ch[0])               # x축 가속도의 진폭 스펙트럼
top = sorted(range(1, len(sp)), key=lambda i: -sp[i])[:3]
for i in top:
    print("  {:5.2f}Hz  진폭 {:.3f}g".format(i * FS / N, sp[i]))
