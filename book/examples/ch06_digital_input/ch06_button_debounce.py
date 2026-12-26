# ch06_button_debounce.py — 20ms 동안 유지된 변화만 인정한다
from machine import Pin
import time

BUTTON_PIN = 17
DEBOUNCE_MS = 20

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

count = 0
stable = button.value()            # 확정된 값
last_raw = stable                  # 마지막으로 읽은 원래 값
changed_at = time.ticks_ms()       # 원래 값이 마지막으로 바뀐 시각

while True:
    raw = button.value()
    now = time.ticks_ms()

    if raw != last_raw:
        # 값이 바뀌었다 → 아직 믿지 않고 시각만 기록
        last_raw = raw
        changed_at = now
    elif raw != stable and time.ticks_diff(now, changed_at) >= DEBOUNCE_MS:
        # 바뀐 값이 20ms 동안 유지되었다 → 확정
        stable = raw
        if stable == 0:
            count += 1
            print("눌림 횟수:", count)

    time.sleep_ms(1)
