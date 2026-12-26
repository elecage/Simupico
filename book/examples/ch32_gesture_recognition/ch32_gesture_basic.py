# ch32_gesture_basic.py — 0.5초마다 최근 2초 창을 분류해 결과를 그대로 출력한다
from machine import Pin, I2C
import time
import features
from gesture import Gesture
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50              # 2초 창, 0.5초마다 (75% 겹침)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
g = Gesture()                               # /gesture_model.json, /gesture_trees.csv
print("모델:", "emlearn_trees" if g.native else "trees.py")
s = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)
win = features.SlidingWindow(6, SIZE, HOP)

s.start()
t0 = time.ticks_ms()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(5)
        continue
    if not win.push(block):
        continue
    ch = features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb)
    label, prob = g.predict(ch)
    print("{:5.1f}초  {:9s} {:3.0f}%".format(time.ticks_diff(time.ticks_ms(), t0) / 1000, label, prob * 100))
