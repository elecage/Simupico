# ch32_gesture.py — 후처리(다수결 + 신뢰도 임계값)로 제스처 한 번에 한 번만 알린다
from machine import Pin, I2C
import time
import features
from gesture import Gesture, Smoother
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50
led = Pin(15, Pin.OUT)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
g = Gesture()
sm = Smoother(n=3, threshold=0.8, rest="still")    # 최근 창 3개, 득표율 80% 이상만 믿는다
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
    event = sm.update(label, prob)
    if event:
        print("{:5.1f}초  → {}".format(time.ticks_diff(time.ticks_ms(), t0) / 1000, event))
        led.on()
        time.sleep_ms(100)
        led.off()
    if s.overruns:
        print("처리가 늦어 버퍼를 놓쳤다:", s.overruns)
        s.overruns = 0
