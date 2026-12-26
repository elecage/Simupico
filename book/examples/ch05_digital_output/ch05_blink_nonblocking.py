# ch05_blink_nonblocking.py — 두 LED를 서로 다른 주기로 동시에 깜빡인다
from machine import Pin
import time

LED_A_PIN = 15
PERIOD_A_MS = 500
PERIOD_B_MS = 130

led_a = Pin(LED_A_PIN, Pin.OUT)
led_b = Pin("LED", Pin.OUT)

last_a = last_b = time.ticks_ms()

while True:
    now = time.ticks_ms()

    if time.ticks_diff(now, last_a) >= PERIOD_A_MS:
        led_a.toggle()
        last_a = time.ticks_add(last_a, PERIOD_A_MS)

    if time.ticks_diff(now, last_b) >= PERIOD_B_MS:
        led_b.toggle()
        last_b = time.ticks_add(last_b, PERIOD_B_MS)

    # 여기에 버튼 읽기, 통신 처리 같은 다른 일을 넣을 수 있다
