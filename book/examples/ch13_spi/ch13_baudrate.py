# ch13_baudrate.py — 요청한 클럭과 실제 클럭을 비교한다
from machine import SPI, Pin

spi = SPI(1, sck=Pin(10), mosi=Pin(11), miso=Pin(12))
for want in (100_000, 1_000_000, 1_320_000, 5_000_000, 10_000_000, 20_000_000, 30_000_000):
    spi.init(baudrate=want)
    print(f"{want:>9d} → {spi}")
