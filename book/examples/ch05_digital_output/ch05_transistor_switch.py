# ch05_transistor_switch.py — NPN 트랜지스터로 5V 흰색 LED를 켜고 끈다
from machine import Pin
import time

SWITCH_PIN = 16

switch = Pin(SWITCH_PIN, Pin.OUT, value=0)

try:
    while True:
        switch.on()
        time.sleep(1)
        switch.off()
        time.sleep(1)
finally:
    switch.off()
