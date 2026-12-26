# ch32_gesture_oled.py — 인식한 제스처를 OLED에 한글로 표시하고 제스처별 횟수를 센다
from machine import Pin, I2C
import time
import ssd1306
import features
from hangulfont import HangulFont
from gesture import Gesture, Smoother
from mpu6050 import MPU6050
from sampler import Sampler

RATE, SIZE, HOP = 100, 200, 50
KOREAN = {"still": "정지", "leftright": "좌우", "updown": "상하", "circle": "원"}
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)   # MPU6050(0x68)과 OLED(0x3C)가 한 버스에
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
big = HangulFont("/fonts/galmuri14.hgf")
small = HangulFont("/fonts/galmuri11.hgf")
imu = MPU6050(i2c)
g = Gesture()
sm = Smoother(n=3, threshold=0.8, rest="still")
count = {k: 0 for k in g.labels}
last = "-"


def draw(label, prob):
    oled.fill(0)
    big.text(oled, KOREAN[label], 0, 0)                 # 지금 창의 판단
    oled.rect(56, 3, 72, 10, 1)                         # 득표율 막대
    oled.rect(58, 5, int(68 * prob), 6, 1, True)
    small.text(oled, "알림: " + last, 0, 22)            # 마지막으로 알린 제스처
    small.text(oled, "좌우 {}  상하 {}  원 {}".format(count["leftright"], count["updown"], count["circle"]), 0, 44)
    oled.show()


s = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)
win = features.SlidingWindow(6, SIZE, HOP)
s.start()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(5)
        continue
    if not win.push(block):
        continue
    label, prob = g.predict(features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb))
    event = sm.update(label, prob)
    if event:
        count[event] += 1
        last = KOREAN[event]
    draw(label, prob)
