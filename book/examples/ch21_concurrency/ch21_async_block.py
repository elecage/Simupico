# ch21_async_block.py — 태스크 하나가 time.sleep()을 쓰면 모든 태스크가 늦어진다
import asyncio
import time

TICK_MS = 10                        # 감시 태스크가 깨어나야 하는 간격
BLOCKING = True                     # False로 바꿔 비교한다

late_max = 0


async def tick_task():
    """10ms마다 깨어나며, 예정보다 얼마나 늦었는지 잰다."""
    global late_max
    t_next = time.ticks_add(time.ticks_ms(), TICK_MS)
    while True:
        await asyncio.sleep_ms(max(0, time.ticks_diff(t_next, time.ticks_ms())))
        late = time.ticks_diff(time.ticks_ms(), t_next)
        late_max = max(late_max, late)
        t_next = time.ticks_add(t_next, TICK_MS)
        if late > TICK_MS:
            t_next = time.ticks_add(time.ticks_ms(), TICK_MS)   # 밀린 차례는 건너뛴다


async def slow_sensor():
    """0.5초 걸리는 센서 읽기를 흉내 낸다."""
    while True:
        if BLOCKING:
            time.sleep_ms(500)                  # 이벤트 루프 전체가 멈춘다
        else:
            await asyncio.sleep_ms(500)         # 기다리는 동안 다른 태스크가 돈다
        await asyncio.sleep_ms(100)


async def main():
    global late_max
    asyncio.create_task(tick_task())
    asyncio.create_task(slow_sensor())
    for _ in range(5):
        late_max = 0
        await asyncio.sleep(1)
        print("지난 1초 동안 가장 크게 늦은 시간: {}ms".format(late_max))


asyncio.run(main())
asyncio.new_event_loop()
