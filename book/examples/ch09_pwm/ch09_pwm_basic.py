# ch09_pwm_basic.py — 듀티비를 바꾸며 LED 밝기와 평균 전압 확인
from machine import Pin, PWM
import time

LED_PIN = 15
FREQ = 1000                     # Hz
DUTIES = (0, 25, 50, 75, 100)   # 듀티비 (%)
HOLD_S = 5                      # 단계마다 유지 시간 (멀티미터로 잴 시간)

led = PWM(Pin(LED_PIN), freq=FREQ, duty_u16=0)

try:
    for pct in DUTIES:
        led.duty_u16(pct * 65535 // 100)
        print(f"듀티비 {pct:3d}%  →  평균 전압 계산값 {3.3 * pct / 100:.3f} V")
        time.sleep(HOLD_S)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)   # 출력을 확실히 0으로
