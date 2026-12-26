# ch09_fade_linear.py — duty_u16를 일정하게 늘려 밝기 바꾸기 (문제 확인용)
from machine import Pin, PWM
import time

LED_PIN = 15
STEPS = 100             # 0~100% 를 100단계로
STEP_MS = 20            # 한 단계 20ms → 2초 동안 밝아짐

led = PWM(Pin(LED_PIN), freq=1000, duty_u16=0)

try:
    while True:
        for i in list(range(STEPS + 1)) + list(range(STEPS, -1, -1)):
            led.duty_u16(i * 65535 // STEPS)     # 선형 증가
            time.sleep_ms(STEP_MS)
        time.sleep_ms(500)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)
