# ch09_slice.py — 같은 슬라이스의 두 핀은 주파수를 공유한다
from machine import Pin, PWM
import time

PIN_A, PIN_B = 14, 15          # 둘 다 슬라이스 7 (GP14 = 7A, GP15 = 7B)


def pct(pwm):
    return round(pwm.duty_u16() * 100 / 65535)


a = PWM(Pin(PIN_A), freq=1000, duty_u16=16384)    # 25%
b = PWM(Pin(PIN_B), freq=1000, duty_u16=49152)    # 75%
print(a)
print(b)
print(f"처음      a: {a.freq()} Hz {pct(a)}%   b: {b.freq()} Hz {pct(b)}%")

b.freq(2000)                        # b의 주파수만 바꾼다
print(f"b 변경 후  a: {a.freq()} Hz {pct(a)}%   b: {b.freq()} Hz {pct(b)}%")

try:
    time.sleep(5)
finally:
    for pwm, pin in ((a, PIN_A), (b, PIN_B)):
        pwm.deinit()
        Pin(pin, Pin.OUT, value=0)
