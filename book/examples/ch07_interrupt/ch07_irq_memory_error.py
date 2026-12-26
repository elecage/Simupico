# ch07_irq_memory_error.py — 하드 ISR에서 메모리를 할당하면 생기는 일
from machine import Pin
import micropython
import time

micropython.alloc_emergency_exception_buf(100)

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
log = []


def bad_handler(pin):
    log.append(time.ticks_ms())     # 빈칸이 없으면 리스트를 늘리려고 메모리 할당 → 실패


button.irq(handler=bad_handler, trigger=Pin.IRQ_FALLING, hard=True)

try:
    while True:
        time.sleep(1)
        print("기록 개수:", len(log))
finally:
    button.irq(handler=None)
