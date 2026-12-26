# ch35_knn_live.py — 저장한 kNN 모델(/knn.bin)을 불러와 제스처를 실시간으로 알아본다
from machine import Pin, I2C
import time
import ssd1306
import features
import knn
from hangulfont import HangulFont
from gesture import Smoother
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50
KOREAN = {"still": "정지", "knock": "두드리기", "twist": "비틀기", "circle": "원"}

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
big = HangulFont("/fonts/galmuri14.hgf")
small = HangulFont("/fonts/galmuri11.hgf")
imu = MPU6050(i2c)
led = Pin(15, Pin.OUT)
t0 = time.ticks_ms()
model = knn.load("/knn.bin")                # 다시 켜도 등록한 제스처가 그대로 있다
print("불러오기 {}ms, 예시 {}개".format(time.ticks_diff(time.ticks_ms(), t0), len(model)))
sm = Smoother(n=3, threshold=0.6, rest="still")     # 득표율(3표 중 2표 이상)
s = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)
win = features.SlidingWindow(6, SIZE, HOP)
last = "-"

s.start()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(5)
        continue
    if not win.push(block):
        continue
    label, dist, vote = model.predict(features.extract(features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb)))
    event = sm.update(label or "still", vote if label else 0.0)    # "모름"은 정지로 본다
    if event:
        last = KOREAN.get(event, event)
        print("→", event)
        led.on()
    else:
        led.off()
    oled.fill(0)
    big.text(oled, KOREAN.get(label, label) if label else "모름", 0, 0)
    small.text(oled, "거리 {:.1f}".format(dist), 64, 2)
    small.text(oled, "알림: " + last, 0, 30)
    oled.show()
