# ch06_button_count.py — 하강 엣지마다 횟수를 센다 (디바운싱 없음)
from machine import Pin
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

count = 0
prev = button.value()

while True:
    now = button.value()
    if prev == 1 and now == 0:      # 하강 엣지 = 눌린 순간
        count += 1
        print("눌림 횟수:", count)
    prev = now
    time.sleep_ms(1)
