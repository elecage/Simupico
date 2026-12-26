# ch06_button_led.py — 버튼을 누르고 있는 동안 GP15 LED를 켠다
from machine import Pin
import time

BUTTON_PIN = 17
LED_PIN = 15

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
led = Pin(LED_PIN, Pin.OUT, value=0)

while True:
    pressed = (button.value() == 0)   # 액티브 로우 → "눌림"으로 변환
    led.value(pressed)
    time.sleep_ms(10)
