# ch07_polling_miss.py — 오래 걸리는 작업 중에는 버튼을 놓친다
from machine import Pin
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
count = 0

while True:
    if button.value() == 0:
        count += 1
        print("눌림 감지:", count)

    time.sleep(2)              # 센서 측정, 통신 등 오래 걸리는 작업을 흉내 냄
