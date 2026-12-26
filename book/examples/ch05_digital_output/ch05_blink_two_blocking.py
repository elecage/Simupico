# ch05_blink_two_blocking.py — sleep으로 두 LED를 다른 주기로 깜빡이려는 시도
from machine import Pin
import time

led_a = Pin(15, Pin.OUT)       # 0.5초마다 바꾸고 싶음
led_b = Pin("LED", Pin.OUT)    # 0.13초마다 바꾸고 싶음

while True:
    led_a.toggle()
    time.sleep_ms(500)
    led_b.toggle()
    time.sleep_ms(130)
