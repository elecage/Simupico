# ch35_knn.py — 나만의 제스처를 버튼으로 등록하고(kNN), 같은 동작과 등록하지 않은 동작으로 시험한다
from machine import Pin, I2C
import ssd1306
import features
import knn
from hangulfont import HangulFont
from button import Button
from capture import Capture
from mpu6050 import MPU6050

GESTURES = ("still", "knock", "twist", "circle")
KOREAN = {"still": "정지", "knock": "두드리기", "twist": "비틀기", "circle": "원", "updown": "상하"}
REPEAT, TEST = 5, 5     # 제스처마다 등록할 횟수, 시험할 횟수
SCALE = False           # 35.2 개선: True (표준화 + "모름" 거르기)
UNKNOWN = "updown"      # 등록하지 않은 동작. 개선에서 "모름"으로 거르는지 본다

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")


def show(top, bottom):
    oled.fill(0)
    font.text(oled, top, 0, 0)
    font.text(oled, bottom, 0, 22)
    oled.show()
    print(top, "|", bottom)


cap = Capture(MPU6050(i2c), Button(17), show)
model = knn.KNN(len(features.NAMES), k=3)

for r in range(REPEAT):                     # 등록 = 예시를 저장하는 것
    for g in GESTURES:
        model.add(cap.take("등록: {} {}/{}".format(KOREAN[g], r + 1, REPEAT)), g)
if SCALE:
    model.fit_scale()
    print("모름 임계값: {:.2f}".format(model.auto_threshold()))
model.save("/knn.bin")

ok = 0
for r in range(TEST):
    for g in GESTURES:
        label, dist, vote = model.predict(cap.take("시험: " + KOREAN[g]))
        ok += label == g
        print("  정답 {:9s} 판단 {:9s} 거리 {:7.2f} 득표 {:.2f}".format(g, str(label), dist, vote))
print("정확도 {}/{}".format(ok, TEST * len(GESTURES)))
if model.threshold is not None:
    rej = 0
    for r in range(TEST):
        label, dist, vote = model.predict(cap.take("등록 안 한 동작: " + KOREAN[UNKNOWN]))
        rej += label is None
        print("  판단 {:9s} 거리 {:7.2f}".format(str(label), dist))
    print("모름으로 거름 {}/{}".format(rej, TEST))
