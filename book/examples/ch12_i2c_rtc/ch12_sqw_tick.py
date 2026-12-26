# ch12_sqw_tick.py — DS3231의 1Hz 사각파로 1초 박자를 받아 시각을 출력한다
from machine import I2C, Pin
import time
from ds3231 import DS3231

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
ds = DS3231(i2c)
sqw = Pin(22, Pin.IN, Pin.PULL_UP)

tick = False


def on_tick(pin):
    global tick
    tick = True


ds.square_wave(1)                          # SQW 핀으로 1Hz 사각파 출력
sqw.irq(trigger=Pin.IRQ_FALLING, handler=on_tick)

try:
    while True:
        if tick:
            tick = False
            h, mi, s = ds.datetime()[4:7]
            print(f"{h:02d}:{mi:02d}:{s:02d}  (ticks {time.ticks_ms()})")
        time.sleep_ms(5)
finally:
    ds.square_wave(None)                   # 사각파를 끄고 인터럽트 모드로 되돌린다
