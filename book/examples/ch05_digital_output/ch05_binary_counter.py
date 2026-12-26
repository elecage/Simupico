# ch05_binary_counter.py — 0~15를 LED 4개에 2진수로 표시한다
from machine import Pin
import time

LED_PINS = (15, 14, 13, 12)     # 비트 0(가장 오른쪽) → 비트 3

leds = [Pin(n, Pin.OUT, value=0) for n in LED_PINS]


def show(number):
    """number의 아래 4비트를 LED에 표시한다."""
    for bit, led in enumerate(leds):
        led.value((number >> bit) & 1)


for n in range(16):
    show(n)
    print(f"{n:2d} = 0b{n:04b}")
    time.sleep_ms(500)
show(0)
