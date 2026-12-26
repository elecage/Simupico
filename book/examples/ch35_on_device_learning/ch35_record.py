# ch35_record.py — 새 사용자의 손 제스처를 버튼으로 하나씩 기록해 /user_<SET>.csv로 저장한다
from machine import Pin, I2C
import ssd1306
import features
from hangulfont import HangulFont
from button import Button
from capture import Capture
from mpu6050 import MPU6050

SET = "train"           # "train": 미세 조정용, "test": 시험용 (한 번씩 실행한다)
REPEAT = 5              # 라벨마다 기록할 횟수
LABELS = ("still", "leftright", "updown", "circle")
KOREAN = {"still": "정지", "leftright": "좌우", "updown": "상하", "circle": "원"}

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
path = "/user_{}.csv".format(SET)
n = 0
stop = False
with open(path, "w") as f:
    f.write(",".join(["label"] + features.NAMES) + "\n")
    for r in range(REPEAT):
        for label in LABELS:                # 라벨을 번갈아 기록한다 (지치거나 익숙해지는 영향을 나눈다)
            feat = cap.take("{} {}/{}".format(KOREAN[label], r + 1, REPEAT))
            if feat is None:                # 버튼을 길게 누르면 그만한다
                stop = True
                break
            f.write(label + "".join(",{:.6g}".format(v) for v in feat) + "\n")
            n += 1
        if stop:
            break
show("저장 {}개".format(n), path)
