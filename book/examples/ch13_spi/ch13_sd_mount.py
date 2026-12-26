# ch13_sd_mount.py — SD 카드를 /sd에 마운트하고 용량과 파일 목록을 보여 준다
from machine import SPI, Pin
import os
import vfs
import sdcard

SCK, MOSI, MISO, CS = 10, 11, 12, 9

spi = SPI(1, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
cs = Pin(CS, Pin.OUT, value=1)

sd = sdcard.SDCard(spi, cs)        # 카드 초기화 (100kHz → 1.32MHz)
print(spi)
print(f"카드 용량: {sd.sectors * 512 / 1024**3:.1f}GB ({sd.sectors}블록)")

vfs.mount(sd, "/sd")
print("보드의 /:", os.listdir("/"))
print("카드의 /sd:", os.listdir("/sd"))

st = os.statvfs("/sd")
print(f"빈 공간: {st[0] * st[3] / 1024**3:.1f}GB")

vfs.umount("/sd")
print("마운트 해제")
