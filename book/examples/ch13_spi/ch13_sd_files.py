# ch13_sd_files.py — SD 카드에 파일을 만들고, 이어 쓰고, 읽고, 지운다
from machine import SPI, Pin
import os
import vfs
import sdcard

SCK, MOSI, MISO, CS = 10, 11, 12, 9

spi = SPI(1, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
vfs.mount(sdcard.SDCard(spi, Pin(CS, Pin.OUT, value=1)), "/sd")

with open("/sd/hello.txt", "w") as f:       # 새로 쓰기 (있으면 내용을 지움)
    f.write("안녕, SD 카드\n")
with open("/sd/hello.txt", "a") as f:       # 이어 쓰기
    f.write("두 번째 줄\n")

with open("/sd/hello.txt") as f:            # 읽기
    print(f.read(), end="")
print("크기:", os.stat("/sd/hello.txt")[6], "바이트")

os.mkdir("/sd/data")                         # 폴더 만들기
print(os.listdir("/sd"))
os.rmdir("/sd/data")                         # 빈 폴더 지우기
os.remove("/sd/hello.txt")                   # 파일 지우기

vfs.umount("/sd")
