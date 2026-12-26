# ch14_johab.py — 조합형 글꼴로 한글을 표시한다
from machine import I2C, Pin
import gc
import ssd1306
from johab import JohabFont

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

gc.collect()
before = gc.mem_free()
font = JohabFont("/fonts/jamo844.bin")
gc.collect()
print("글꼴이 쓰는 RAM:", before - gc.mem_free(), "바이트")

oled.fill(0)
font.text(oled, "조합형 한글", 0, 0)
font.text(oled, "똠방각하 뷁", 0, 16)
font.text(oled, "온도 23.5C", 0, 32)
font.text(oled, "닭 앉다 읊조림", 0, 48)
oled.show()
