# ch14_effects.py — 반전, 밝기, 스크롤
from machine import I2C, Pin
import time
import ssd1306

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

oled.fill(0)
oled.text("INVERT / CONTRAST", 0, 0)
oled.text("SCROLL", 40, 32)
oled.show()
time.sleep(1)

for _ in range(2):                         # 반전 두 번
    oled.invert(1); time.sleep_ms(500)
    oled.invert(0); time.sleep_ms(500)

for level in (255, 128, 32, 1, 255):       # 밝기 바꾸기
    oled.contrast(level)
    time.sleep_ms(500)

for _ in range(64):                        # 아래로 한 칸씩 밀기
    oled.scroll(0, 1)
    oled.show()
    time.sleep_ms(30)
