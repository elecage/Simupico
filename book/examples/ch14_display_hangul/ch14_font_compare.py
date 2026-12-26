# ch14_font_compare.py — 변환한 두 글꼴을 한 화면에서 비교한다
from machine import I2C, Pin
import ssd1306
from hangulfont import HangulFont

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
small = HangulFont("/fonts/galmuri9.hgf")
big = HangulFont("/fonts/nanum16.hgf")

oled.fill(0)
y = 0
small.text(oled, "갈무리9 작은 글자", 0, y)
y += small.height + 2                  # 글꼴의 칸 높이만큼 내려간다
big.text(oled, "나눔 16", 0, y)
y += big.height + 2
small.text(oled, "온도 23.5C 습도 48%", 0, y)
oled.show()
