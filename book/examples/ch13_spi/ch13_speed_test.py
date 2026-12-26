# ch13_speed_test.py — 클럭을 바꿔 가며 SD 카드의 쓰기·읽기 속도와 데이터 손상을 확인한다
# 중요한 파일이 없는 카드로 시험한다. 클럭이 너무 높으면 파일 시스템이 손상될 수 있다
from machine import SPI, Pin
import os
import time
import vfs
import sdcard

SCK, MOSI, MISO, CS = 10, 11, 12, 9
SIZE = 16 * 1024                                 # 시험 파일 16KB
BAUDS = (1_000_000, 4_000_000, 8_000_000, 12_000_000, 24_000_000)
PATH = "/sd/speed.bin"

Pin(MISO, Pin.IN, Pin.PULL_UP)
spi = SPI(1, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
vfs.mount(sdcard.SDCard(spi, Pin(CS, Pin.OUT, value=1)), "/sd")

block = bytes(i & 0xFF for i in range(512))      # 0~255가 두 번 들어 있는 512바이트
buf = bytearray(512)


def actual_baud(spi):
    s = str(spi)                                 # "SPI(1, baudrate=8000000, ..."
    i = s.index("baudrate=") + 9
    return int(s[i:s.index(",", i)])


for want in BAUDS:
    spi.init(baudrate=want)            # 마운트한 뒤에도 클럭을 바꿀 수 있다
    mhz = actual_baud(spi) / 1_000_000
    try:
        t0 = time.ticks_ms()
        with open(PATH, "wb") as f:
            for _ in range(SIZE // 512):
                f.write(block)
        t_write = time.ticks_diff(time.ticks_ms(), t0)

        bad = 0
        t0 = time.ticks_ms()
        with open(PATH, "rb") as f:
            for _ in range(SIZE // 512):
                f.readinto(buf)
                if buf != block:
                    bad += 1
        t_read = time.ticks_diff(time.ticks_ms(), t0)
    except OSError as e:
        print(f"{mhz:5.2f}MHz  오류: {e}")
        break
    kb = SIZE / 1024
    print(f"{mhz:5.2f}MHz  쓰기 {kb / t_write * 1000:6.1f}KB/s  "
          f"읽기 {kb / t_read * 1000:6.1f}KB/s  틀린 블록 {bad}")

spi.init(baudrate=1_000_000)
os.remove(PATH)
vfs.umount("/sd")
