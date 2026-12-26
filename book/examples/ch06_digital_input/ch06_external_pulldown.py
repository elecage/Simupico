# ch06_external_pulldown.py — 외부 풀다운으로 정오표 E9를 피한다
# 회로: 3V3(OUT) ─ 버튼 ─ GP17 ─ 4.7kΩ ─ GND
from machine import Pin
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN)    # 내장 풀업·풀다운을 쓰지 않음

while True:
    print(button.value())
    time.sleep_ms(200)
