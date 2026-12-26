# ch12_ds3231_clock.py — DS3231 시계: 1초마다 시각을 출력하고, 연결이 끊겨도 멈추지 않는다
from machine import I2C, Pin
import time
from ds3231 import DS3231

WEEK = ("월", "화", "수", "목", "금", "토", "일")

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
ds = None
last_sec = -1

while True:
    try:
        if ds is None:
            ds = DS3231(i2c)                       # 응답이 없으면 OSError
            if ds.lost_power():
                print("경고: DS3231 시각이 초기화됨. ch12_rtc_set.py로 다시 맞추세요.")
        y, mo, d, w, h, mi, s, _ = ds.datetime()
        if s != last_sec:                          # 초가 바뀌었을 때만 출력
            last_sec = s
            print(f"{y}-{mo:02d}-{d:02d}({WEEK[w]}) {h:02d}:{mi:02d}:{s:02d}")
    except OSError as e:
        print("DS3231 응답 없음:", e)
        ds = None                                  # 다음 반복에서 다시 연결 시도
        time.sleep_ms(1000)
    time.sleep_ms(50)
