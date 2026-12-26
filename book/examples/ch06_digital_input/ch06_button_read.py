# ch06_button_read.py — 버튼 값을 0.1초마다 출력한다
from machine import Pin
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

while True:
    print(button.value())
    time.sleep_ms(100)
