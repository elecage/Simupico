# ch06_button_with_blink.py — 보드 LED를 깜빡이면서 버튼으로 GP15 LED를 제어한다
from machine import Pin
import time
from button import Button

BLINK_HALF_MS = 250

btn = Button(17)
led = Pin(15, Pin.OUT, value=0)
board_led = Pin("LED", Pin.OUT, value=0)
last_blink = time.ticks_ms()

try:
    while True:
        # 작업 1: 보드 LED 점멸 (5.2절의 비차단 방식)
        now = time.ticks_ms()
        if time.ticks_diff(now, last_blink) >= BLINK_HALF_MS:
            last_blink = time.ticks_add(last_blink, BLINK_HALF_MS)
            board_led.toggle()

        # 작업 2: 버튼 처리
        event = btn.update()
        if event == "short":
            led.toggle()
        elif event == "long":
            led.off()
finally:
    led.off()
    board_led.off()
