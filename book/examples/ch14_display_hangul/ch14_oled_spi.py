# ch14_oled_spi.py — SPI로 연결한 OLED (핀 7개인 모듈)
from machine import SPI, Pin
import ssd1306

spi = SPI(1, baudrate=10_000_000, sck=Pin(10), mosi=Pin(11), miso=None)
oled = ssd1306.SSD1306_SPI(128, 64, spi, dc=Pin(14), res=Pin(13), cs=Pin(9))
oled.fill(0)
oled.text("SPI OLED", 0, 0)
oled.show()
