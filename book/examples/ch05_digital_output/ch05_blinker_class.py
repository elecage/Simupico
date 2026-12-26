# ch05_blinker_class.py — 비차단 점멸을 클래스로 만든다
from machine import Pin
import time


class Blinker:
    """주기적으로 출력을 뒤집는다. 반복문에서 update()를 계속 부른다."""

    def __init__(self, pin, period_ms):
        self.pin = pin
        self.half = period_ms // 2          # 켜짐과 꺼짐이 반씩
        self.last = time.ticks_ms()

    def update(self):
        now = time.ticks_ms()
        if time.ticks_diff(now, self.last) >= self.half:
            self.last = time.ticks_add(self.last, self.half)
            self.pin.toggle()


blinkers = [
    Blinker(Pin(15, Pin.OUT), 1000),        # 1초 주기
    Blinker(Pin("LED", Pin.OUT), 260),      # 0.26초 주기
]

while True:
    for b in blinkers:
        b.update()
