# ch07_irq_schedule.py — 하드 ISR은 시각만 기록하고, 처리는 예약 함수에 맡긴다
from machine import Pin
import micropython
import time

micropython.alloc_emergency_exception_buf(100)   # 7.6절

BUTTON_PIN = 17

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

last_us = time.ticks_us()
busy = False                        # 예약 함수가 아직 실행되지 않았으면 True


def report(t_us):
    """예약 함수: 메모리 할당, 실수 계산, 출력 모두 가능."""
    global last_us, busy
    interval_ms = time.ticks_diff(t_us, last_us) / 1000
    last_us = t_us
    print(f"눌림 - 이전 눌림 뒤 {interval_ms:.1f} ms")
    busy = False


def on_press(pin):
    """하드 ISR: 시각만 읽고 예약한다."""
    global busy
    t = time.ticks_us()             # 작은 정수 — 할당 없음
    if not busy:                    # 아직 처리 중이면 이번 것은 건너뜀
        busy = True
        micropython.schedule(report, t)


button.irq(handler=on_press, trigger=Pin.IRQ_FALLING, hard=True)

try:
    while True:
        time.sleep(1)               # 메인은 다른 일을 해도 된다
finally:
    button.irq(handler=None)
