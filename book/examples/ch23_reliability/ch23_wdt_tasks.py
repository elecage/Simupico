# ch23_wdt_tasks.py — 모든 태스크가 제때 보고했을 때만 워치독에 feed()한다
import bootstate
from machine import Pin, WDT
import asyncio
import time

BUTTON_PIN = 17
WDT_MS = 5000
CHECK_MS = 1000                     # 감시 태스크가 확인하는 간격

btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)


class Health:
    """태스크마다 "마지막으로 보고한 시각"과 "허용 간격"을 기록한다."""

    def __init__(self):
        self.last = {}
        self.limit = {}

    def register(self, name, limit_ms):
        self.limit[name] = limit_ms
        self.last[name] = time.ticks_ms()

    def beat(self, name):
        self.last[name] = time.ticks_ms()

    def late(self):
        """허용 간격을 넘긴 태스크 이름들."""
        now = time.ticks_ms()
        return [n for n in self.limit if time.ticks_diff(now, self.last[n]) > self.limit[n]]


health = Health()


async def sensor_task():
    health.register("sensor", 2000)
    n = 0
    while True:
        n += 1
        if n == 10 and btn.value() == 0:
            print("sensor: 응답 없는 센서를 기다리며 멈춤")
            await asyncio.Event().wait()        # 아무도 set()하지 않는 이벤트: 영원히 대기
        health.beat("sensor")
        await asyncio.sleep_ms(500)


async def report_task():
    health.register("report", 5000)
    while True:
        print(time.ticks_ms(), "보고")
        health.beat("report")
        await asyncio.sleep(2)


async def supervisor(wdt):
    while True:
        bad = health.late()
        if bad:
            print("늦은 태스크:", bad, "→ feed()하지 않음")   # 23.3절에서는 로그에 남긴다
        else:
            wdt.feed()
        await asyncio.sleep_ms(CHECK_MS)


async def main():
    wdt = WDT(timeout=WDT_MS)
    asyncio.create_task(sensor_task())
    asyncio.create_task(report_task())
    await supervisor(wdt)


print("부팅 이유:", bootstate.reason)
print("GP17 버튼을 누르고 있으면 5초쯤 뒤 sensor 태스크가 멈춥니다")
asyncio.run(main())
