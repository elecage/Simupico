# ch12_bus_stuck.py — 버스 멈춤을 일부러 만들고 복구한다
from machine import I2C, Pin
import time
import i2cutil
from ds3231 import DS3231

SCL, SDA = 21, 20
ADDR = 0x68


def make_i2c():
    return I2C(0, scl=Pin(SCL), sda=Pin(SDA), freq=400_000)


def jam_bus():
    """읽기를 시작한 뒤 도중에 클럭을 멈춰, DS3231이 SDA를 LOW로 붙잡게 만든다."""
    make_i2c().writeto(ADDR, b"\x00")      # 다음에 읽을 레지스터를 0x00(초)으로
    c = Pin(SCL, Pin.OPEN_DRAIN, value=1)
    d = Pin(SDA, Pin.OPEN_DRAIN, value=1)
    us = lambda: time.sleep_us(5)
    d.value(0); us(); c.value(0); us()      # START
    for i in range(7, -1, -1):              # 주소 0x68 + 읽기(1) = 0xD1
        d.value((0xD1 >> i) & 1); us()
        c.value(1); us(); c.value(0); us()
    d.value(1); us()
    c.value(1); us(); c.value(0); us()      # 9번째 클럭: DS3231의 ACK
    c.value(1)                              # 여기서 멈춘다. 초 레지스터의 첫 비트(항상 0)가 SDA에 남는다


jam_bus()
print("SDA 선:", Pin(SDA, Pin.IN).value())

try:
    DS3231(make_i2c()).datetime()
    print("읽기 성공")
except OSError as e:
    print("읽기 실패:", e)

n = i2cutil.recover(SCL, SDA)
print("복구에 쓴 클럭 수:", n)

ds = DS3231(make_i2c())
print("복구 후 시각:", ds.datetime())
