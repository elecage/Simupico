# ch03_blink_n.py
from machine import Pin
import time

led = Pin("LED", Pin.OUT)

for i in range(5):
    print(f"{i + 1}번째")
    led.on()
    time.sleep_ms(200)
    led.off()
    time.sleep_ms(300)
