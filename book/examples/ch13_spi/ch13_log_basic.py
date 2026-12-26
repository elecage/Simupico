# ch13_log_basic.py — 1초마다 칩 온도를 SD 카드에 기록한다 (문제가 있는 버전)
from machine import SPI, Pin
import time
import vfs
import sdcard
import chipsensor

SCK, MOSI, MISO, CS = 10, 11, 12, 9

spi = SPI(1, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
vfs.mount(sdcard.SDCard(spi, Pin(CS, Pin.OUT, value=1)), "/sd")

f = open("/sd/temp.csv", "a")
count = 0
while True:
    t = time.localtime()
    line = "%04d-%02d-%02d %02d:%02d:%02d,%.2f\n" % (t[:6] + (chipsensor.read_temp(),))
    f.write(line)
    count += 1
    print(count, line, end="")
    time.sleep_ms(1000)
