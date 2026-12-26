# ch14_draw.py — framebuf의 도형 그리기
from machine import I2C, Pin
from array import array
import ssd1306

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

oled.fill(0)
oled.text("framebuf", 32, 0)
oled.hline(0, 10, 128, 1)                      # 제목 아래 가로선
oled.rect(4, 16, 30, 20, 1)                    # 빈 사각형
oled.rect(40, 16, 30, 20, 1, True)             # 채운 사각형
oled.ellipse(92, 26, 10, 10, 1)                # 원
oled.ellipse(116, 26, 8, 10, 1, True)          # 채운 타원
oled.line(4, 63, 60, 40, 1)                    # 대각선
arrow = array("h", [0, 8, 16, 0, 16, 5, 30, 5, 30, 11, 16, 11, 16, 16])
oled.poly(72, 42, arrow, 1, True)              # 화살표 모양 다각형
oled.show()
