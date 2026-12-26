# ch14_hgf.py — 플래시의 글꼴 파일로 한글 11,172자를 모두 표시한다
from machine import I2C, Pin
import gc
import ssd1306
from hangulfont import HangulFont

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)

gc.collect()
before = gc.mem_free()
font = HangulFont("/fonts/galmuri11.hgf")
gc.collect()
print("글꼴이 쓰는 RAM:", before - gc.mem_free(), "바이트")

oled.fill(0)
font.text(oled, "갈무리 글꼴 파일", 0, 0)
font.text(oled, "똠방각하 펲시콜라", 0, 16)
font.text(oled, "Hello, 피코 2 W!", 0, 32)
oled.rect(0, 48, 128, 16, 1, True)                 # 흰 띠
font.text(oled, "반전 글자", 4, 50, 0)           # 흰 띠 위에 검은 글자
oled.show()
