# ch06_button_class.py — 짧게 누르면 LED 전환, 길게 누르면 LED 끄기
from machine import Pin
import time
from button import Button

BUTTON_PIN = 17
LED_PIN = 15

btn = Button(BUTTON_PIN)
led = Pin(LED_PIN, Pin.OUT, value=0)

try:
    while True:
        event = btn.update()
        if event == "short":
            led.toggle()
            print("짧게 누름 → LED 전환")
        elif event == "long":
            led.off()
            print("길게 누름 → LED 끄기")
        time.sleep_ms(5)
finally:
    led.off()          # 프로그램이 어떻게 끝나든 LED는 끈다 (5.6절)
