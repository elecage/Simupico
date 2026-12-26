# ch13_tc_basic.py — 써모커플 온도를 0.5초마다 읽고 고장을 알린다
from machine import SPI, Pin
import time
from max31855 import MAX31855

SCK, MOSI, MISO, CS = 6, 7, 4, 5

spi = SPI(0, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
tc = MAX31855(spi, CS)

while True:
    try:
        t, cj = tc.read()
        print(f"써모커플 {t:7.2f} °C   냉접점 {cj:6.2f} °C")
    except OSError as e:
        print(e)
    time.sleep_ms(500)
