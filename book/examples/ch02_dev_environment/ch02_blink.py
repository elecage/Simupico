# ch02_blink.py
# 2.5 보드 LED를 0.5초 간격으로 깜빡이기
from machine import Pin
import time

led = Pin("LED", Pin.OUT)

while True:
    led.toggle()
    time.sleep(0.5)
