# ch06_e9_test.py — 내장 풀다운에서 정오표 E9 증상을 확인한다
# 회로: 버튼 한쪽 → GP17(물리 핀 22), 대각선 반대쪽 → 3V3(OUT)(물리 핀 36)
from machine import Pin
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_DOWN)

while True:
    print(button.value())
    time.sleep_ms(200)
