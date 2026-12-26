# ch05_blink.py — GP15 LED를 0.5초 간격으로 깜빡인다
from machine import Pin
import time

LED_PIN = 15

led = Pin(LED_PIN, Pin.OUT)

while True:
    led.toggle()
    time.sleep_ms(500)
