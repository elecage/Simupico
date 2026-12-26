# ch33_gesture_nn.py — 32장의 실시간 손 제스처 인식을 int8 신경망으로 바꾼다
from machine import Pin, I2C
import time
import features
import tinynn
from gesture import Smoother
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50
led = Pin(15, Pin.OUT)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
model = tinynn.load("/mlp_int8.json")       # 랜덤 포레스트 대신 신경망
sm = Smoother(n=3, threshold=0.8, rest="still")    # 득표율 대신 softmax 확률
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
    feat = features.extract(features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb))
    label, p = model.best(feat)
    event = sm.update(label, p)
    if event:
        print("{:5.1f}초  → {} ({:.0f}%)".format(time.ticks_diff(time.ticks_ms(), t0) / 1000, event, p * 100))
        led.on()
        time.sleep_ms(100)
        led.off()
