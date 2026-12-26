# ch08_clock.py — Timer와 RTC로 만든 디지털 시계
from machine import RTC, Timer

WEEK = ("월", "화", "수", "목", "금", "토", "일")

rtc = RTC()
# rtc.datetime((2026, 10, 13, 1, 9, 0, 0, 0))   # 필요하면 직접 설정 (화요일 09:00:00)


def show(t):
    y, mo, d, w, h, mi, s, _ = rtc.datetime()
    print(f"{y}-{mo:02d}-{d:02d}({WEEK[w]}) {h:02d}:{mi:02d}:{s:02d}")


tim = Timer(mode=Timer.PERIODIC, period=1000, callback=show)
