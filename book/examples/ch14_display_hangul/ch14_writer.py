# ch14_writer.py — font_to_py로 변환한 갈무리 글꼴로 한글을 표시한다
from machine import I2C, Pin
import ssd1306
from writer import Writer
import galmuri11_ko                   # 필요한 글자만 들어 있는 글꼴

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
wri = Writer(oled, galmuri11_ko, verbose=False)

oled.fill(0)
Writer.set_textpos(oled, 0, 0)         # (행 y, 열 x) 순서
wri.printstring("온도 23.5°C")
Writer.set_textpos(oled, 16, 0)
wri.printstring("습도 48%")
Writer.set_textpos(oled, 32, 0)
wri.printstring("시각 12:30")
Writer.set_textpos(oled, 48, 0)
wri.printstring("설정 저장")
oled.show()
