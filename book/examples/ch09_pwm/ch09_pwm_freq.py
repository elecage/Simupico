# ch09_pwm_freq.py — 듀티비 50%에서 주파수만 바꿔 깜빡임 관찰
from machine import Pin, PWM
import time

LED_PIN = 15
FREQS = (10, 25, 50, 100, 1000)    # Hz
HOLD_S = 4

led = PWM(Pin(LED_PIN), freq=FREQS[0], duty_u16=32768)

try:
    for f in FREQS:
        led.freq(f)
        print(f"{f:5d} Hz  (한 주기 {1000 / f:.1f} ms)")
        time.sleep(HOLD_S)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)
