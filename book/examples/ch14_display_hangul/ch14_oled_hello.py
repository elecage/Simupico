# ch14_oled_hello.py — OLED에 글자를 표시한다
from machine import I2C, Pin
import ssd1306

WIDTH, HEIGHT = 128, 64

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(WIDTH, HEIGHT, i2c)   # 주소 기본값 0x3C

oled.fill(0)                       # 화면 메모리를 모두 0(꺼짐)으로
oled.text("Hello, Pico 2 W", 0, 0)
oled.text("SSD1306 128x64", 0, 16)
oled.rect(0, 32, 128, 32, 1)       # 테두리 사각형
oled.text("OLED OK", 36, 44)
oled.show()                        # 화면 메모리를 OLED로 전송
