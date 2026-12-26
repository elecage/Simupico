# ch21_async_basic.py — LED 두 개를 서로 다른 주기로 깜빡이는 협력형 태스크
from machine import Pin
import asyncio

LED1_PIN, LED2_PIN = 15, 14


async def blink(pin_no, on_ms, off_ms):
    led = Pin(pin_no, Pin.OUT)
    while True:
        led.on()
        await asyncio.sleep_ms(on_ms)       # 기다리는 동안 다른 태스크에 차례를 넘긴다
        led.off()
        await asyncio.sleep_ms(off_ms)


async def counter():
    n = 0
    while True:
        print("카운트", n)
        n += 1
        await asyncio.sleep(1)


async def main():
    asyncio.create_task(blink(LED1_PIN, 500, 500))     # 1Hz
    asyncio.create_task(blink(LED2_PIN, 50, 80))       # 약 7.7Hz
    await counter()                                     # main은 counter가 끝날 때까지 기다린다


try:
    asyncio.run(main())
finally:
    asyncio.new_event_loop()        # 남은 태스크를 지운다 (Thonny에서 다시 실행할 때를 대비)
    Pin(LED1_PIN, Pin.OUT, value=0)
    Pin(LED2_PIN, Pin.OUT, value=0)
