# ch12_rtc_sync.py — 전원을 켤 때 DS3231의 시각으로 내부 RTC를 맞춘다
from machine import I2C, Pin, RTC
import time
from ds3231 import DS3231


def sync_from_ds3231(ds, rtc):
    """DS3231의 초가 바뀌는 순간을 기다렸다가 내부 RTC를 맞춘다."""
    first = ds.datetime()[6]
    start = time.ticks_ms()
    while True:
        dt = ds.datetime()
        if dt[6] != first:                         # 초가 막 바뀌었다
            rtc.datetime(dt)
            return dt
        if time.ticks_diff(time.ticks_ms(), start) > 1500:
            raise OSError("DS3231의 초가 바뀌지 않음 (발진 정지?)")
        time.sleep_ms(1)


i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
rtc = RTC()
try:
    ds = DS3231(i2c)
    if ds.lost_power():
        print("DS3231 시각을 믿을 수 없음: 내부 RTC를 맞추지 않습니다.")
    else:
        dt = sync_from_ds3231(ds, rtc)
        print("내부 RTC 설정:", dt)
except OSError as e:
    print("DS3231 없음:", e)

print("time.localtime():", time.localtime())
