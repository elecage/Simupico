# ch11_usb_input.py — input()으로 PC의 명령 받기 (기본 예제: 기다리는 동안 멈춤)
from machine import Pin
import time

led = Pin("LED", Pin.OUT)
blink_ms = 500

print("명령: fast, slow")
while True:
    led.toggle()
    time.sleep_ms(blink_ms)
    cmd = input("명령> ").strip().lower()     # 엔터를 누를 때까지 여기서 멈춘다
    if cmd == "fast":
        blink_ms = 100
    elif cmd == "slow":
        blink_ms = 500
    print("깜빡임 간격", blink_ms, "ms")
