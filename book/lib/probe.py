# probe.py — 보드의 /lib 폴더에 저장
"""디버그 핀: 코드가 실행되는 순간을 핀의 HIGH·LOW로 내보내 오실로스코프·로직 분석기로 본다 (39.2절).

p = Probe(2)
with p:            # 블록을 실행하는 동안 HIGH
    work()
p.pulse(3)         # 짧은 펄스 3개: 어느 지점을 지났는지 표시
"""
from machine import Pin


class Probe:
    def __init__(self, pin_no):
        self.pin = Pin(pin_no, Pin.OUT, value=0)

    def __enter__(self):
        self.pin.on()
        return self

    def __exit__(self, *exc):
        self.pin.off()

    def pulse(self, n=1):
        for _ in range(n):
            self.pin.on()
            self.pin.off()
