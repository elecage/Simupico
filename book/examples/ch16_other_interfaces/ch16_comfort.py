# ch16_comfort.py — 온습도, 이슬점, 불쾌지수를 OLED에 한글로 표시하고 NeoPixel 색으로 알린다
from machine import I2C, Pin
import time
import ssd1306
from hangulfont import HangulFont
from thsensor import AHT20, dew_point, discomfort_index
from pixels import Pixels

NP_PIN = 22
N = 8

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")
sensor = AHT20(i2c)
px = Pixels(Pin(NP_PIN), N, brightness=0.1)

# 기상청 불쾌지수 단계: (이 값 미만이면, 단계, 색)
LEVELS = [
    (68, "낮음", (0, 160, 255)),
    (75, "보통", (0, 255, 0)),
    (80, "높음", (255, 160, 0)),
    (999, "매우 높음", (255, 0, 0)),
]


def level_of(di):
    for limit, name, color in LEVELS:
        if di < limit:
            return name, color


try:
    while True:
        try:
            t, rh = sensor.measure()
        except OSError as e:
            print("측정 실패:", e)
            time.sleep(2)
            continue
        dp = dew_point(t, rh)
        di = discomfort_index(t, rh)
        name, color = level_of(di)

        oled.fill(0)
        font.text(oled, f"온도 {t:4.1f}도", 0, 0)
        font.text(oled, f"습도 {rh:4.1f}%", 0, 16)
        font.text(oled, f"이슬점 {dp:4.1f}도", 0, 32)
        font.text(oled, f"불쾌지수 {di:3.0f} {name}", 0, 48)
        oled.show()
        px.fill(color)
        px.show()
        time.sleep(2)               # 자기 발열을 줄이려면 1초 이상 간격 (데이터시트)
finally:
    px.off()
