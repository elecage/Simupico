# ch14_tft.py — ST7789 컬러 TFT에 도형과 한글을 그린다
from machine import SPI, Pin
import time
import framebuf
from st7789fb import ST7789, color
from hangulfont import HangulFont

spi = SPI(1, baudrate=24_000_000, polarity=1, phase=1, sck=Pin(10), mosi=Pin(11), miso=None)
tft = ST7789(spi, dc=Pin(14), res=Pin(13))
font = HangulFont("/fonts/galmuri11.hgf", fmt=framebuf.RGB565)

BLACK, WHITE = color(0, 0, 0), color(255, 255, 255)
RED, GREEN, BLUE = color(255, 0, 0), color(0, 255, 0), color(0, 0, 255)
YELLOW = color(255, 220, 0)

tft.fill(BLACK)
tft.rect(0, 0, 240, 30, BLUE, True)
font.text(tft, "컬러 TFT ST7789", 8, 9, WHITE)
for i, c in enumerate((RED, GREEN, BLUE)):
    tft.rect(20 + i * 70, 50, 60, 60, c, True)
tft.ellipse(120, 170, 50, 40, YELLOW, True)
font.text(tft, "빨강 초록 파랑", 60, 120, WHITE)

t0 = time.ticks_ms()
tft.show()
print("show():", time.ticks_diff(time.ticks_ms(), t0), "ms")
