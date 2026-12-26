# ch10_pot_led.py — 가변저항으로 LED 밝기 조절 (9장 감마 보정 적용)
from machine import ADC, Pin, PWM
import time

POT_PIN = 26
LED_PIN = 15
GAMMA = 2.2

pot = ADC(Pin(POT_PIN))
led = PWM(Pin(LED_PIN), freq=1000, duty_u16=0)
TABLE = [round(65535 * (i / 100) ** GAMMA) for i in range(101)]

try:
    while True:
        level = pot.read_u16() * 100 // 65535    # 0~100 단계
        led.duty_u16(TABLE[level])
        time.sleep_ms(20)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)
