# ch07_irq_counter.py — 임계 구역으로 공유 변수를 보호한다
from machine import Pin
import machine
import time

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
count = 0                           # ISR이 올리고, 메인이 가져간다


def on_press(pin):
    global count
    count += 1                      # 작은 정수 계산은 ISR에서 안전


button.irq(handler=on_press, trigger=Pin.IRQ_FALLING, hard=True)

try:
    while True:
        time.sleep(2)

        state = machine.disable_irq()      # 임계 구역 시작
        n = count
        count = 0
        machine.enable_irq(state)          # 임계 구역 끝

        print("최근 2초 동안 눌린 횟수:", n)
finally:
    button.irq(handler=None)
