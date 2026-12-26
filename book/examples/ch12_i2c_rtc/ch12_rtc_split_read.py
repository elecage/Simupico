# ch12_rtc_split_read.py — 레지스터를 하나씩 따로 읽으면 생기는 문제 (기본 예제)
from machine import I2C, Pin
import time

ADDR = 0x68
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)


def bcd2dec(b):
    return (b >> 4) * 10 + (b & 0x0F)


while True:
    sec = bcd2dec(i2c.readfrom_mem(ADDR, 0x00, 1)[0])      # 초를 따로 읽고
    time.sleep_ms(300)                                     # 그 사이에 다른 일을 했다고 가정
    minute = bcd2dec(i2c.readfrom_mem(ADDR, 0x01, 1)[0])   # 분을 따로 읽는다
    print(f"{minute:02d}분 {sec:02d}초")
    time.sleep_ms(700)
