# ch05_led_chaser.py — LED 4개를 차례로 켠다
from machine import Pin
import time

LED_PINS = (12, 13, 14, 15)
STEP_MS = 150

leds = [Pin(n, Pin.OUT, value=0) for n in LED_PINS]

try:
    while True:
        for led in leds:                    # 앞으로
            led.on()
            time.sleep_ms(STEP_MS)
            led.off()
        for led in reversed(leds[1:-1]):    # 뒤로 (양 끝 제외)
            led.on()
            time.sleep_ms(STEP_MS)
            led.off()
finally:
    for led in leds:
        led.off()
