# ch31_window_live.py — 0.5초마다 최근 2초 창을 만들어 회전 크기를 출력한다 (75% 겹침)
from machine import Pin, I2C
import time
import features
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50              # 2초 창, 0.5초마다
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)       # 타이머가 50개씩 넘겨준다
win = features.SlidingWindow(6, SIZE, HOP)

s.start()
t0 = time.ticks_ms()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(5)
        continue
    if not win.push(block):                 # 처음 2초는 창이 덜 찼다
        continue
    ch = features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb)
    g = features.magnitude(ch[3], ch[4], ch[5])
    mean_rot = sum(g) / SIZE
    print("{:5.1f}초  평균 회전 {:6.1f}°/s {}".format(
        time.ticks_diff(time.ticks_ms(), t0) / 1000, mean_rot, "#" * int(mean_rot / 10)))
