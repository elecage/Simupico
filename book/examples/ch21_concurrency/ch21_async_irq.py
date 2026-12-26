# ch21_async_irq.py — 버튼 인터럽트를 ThreadSafeFlag로 태스크에 전달한다
from machine import Pin
import asyncio
import time

BUTTON_PIN = 17
LED_PIN = 15
DEBOUNCE_MS = 30

flag = asyncio.ThreadSafeFlag()     # 인터럽트에서 set()해도 안전한 깃발
mode_changed = asyncio.Event()      # 태스크끼리 알릴 때 쓰는 이벤트
state = {"mode": 0}                 # 0: 느리게, 1: 빠르게, 2: 꺼짐


def on_press(pin):
    flag.set()                      # IRQ에서는 깃발만 올린다


async def button_task(btn):
    while True:
        await flag.wait()                       # 깃발이 올라올 때까지 잠든다
        await asyncio.sleep_ms(DEBOUNCE_MS)     # 채터링이 가라앉을 때까지
        if btn.value() == 0:                    # 아직 눌려 있으면 진짜 누름
            state["mode"] = (state["mode"] + 1) % 3
            mode_changed.set()
            while btn.value() == 0:             # 뗄 때까지 기다린다
                await asyncio.sleep_ms(10)


async def led_task(led):
    periods = (500, 100, 0)
    while True:
        p = periods[state["mode"]]
        if p == 0:
            led.off()
            await mode_changed.wait()           # 모드가 바뀔 때까지 아무것도 하지 않는다
        else:
            led.toggle()
            await asyncio.sleep_ms(p)


async def report_task():
    while True:
        await mode_changed.wait()
        mode_changed.clear()
        print(time.ticks_ms(), "모드", state["mode"])


async def main():
    btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
    btn.irq(on_press, Pin.IRQ_FALLING)
    led = Pin(LED_PIN, Pin.OUT)
    asyncio.create_task(led_task(led))
    asyncio.create_task(report_task())
    await button_task(btn)


try:
    asyncio.run(main())
finally:
    asyncio.new_event_loop()
    Pin(LED_PIN, Pin.OUT, value=0)
