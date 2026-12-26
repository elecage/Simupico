# ch09_fade_gamma.py — 감마 보정 표로 눈에 고르게 보이는 밝기 변화
from machine import Pin, PWM
import time

LED_PIN = 15
STEPS = 100
STEP_MS = 20
GAMMA = 2.2

# 밝기 단계(0~100) → duty_u16 변환 표. 시작할 때 한 번만 계산한다
TABLE = [round(65535 * (i / STEPS) ** GAMMA) for i in range(STEPS + 1)]

led = PWM(Pin(LED_PIN), freq=1000, duty_u16=0)

print("밝기 10%, 50%, 90% →", TABLE[10], TABLE[50], TABLE[90])

try:
    while True:
        for i in list(range(STEPS + 1)) + list(range(STEPS, -1, -1)):
            led.duty_u16(TABLE[i])
            time.sleep_ms(STEP_MS)
        time.sleep_ms(500)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)
