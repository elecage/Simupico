# ch21_async_app.py — 태스크로 나눈 작은 장치: 깜빡임, 가변저항, 버튼, 느린 센서, 상태 보고
from machine import Pin, ADC
import asyncio
import time
import random

LED_PIN, BUTTON_PIN, POT_PIN = 15, 17, 26
SENSOR_TIMEOUT_MS = 300             # 센서가 이보다 늦으면 포기한다


class App:
    def __init__(self):
        self.led = Pin(LED_PIN, Pin.OUT)
        self.btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
        self.pot = ADC(POT_PIN)
        self.flag = asyncio.ThreadSafeFlag()
        self.running = True                 # 버튼으로 깜빡임을 멈추고 다시 시작
        self.period_ms = 500
        self.temp = None
        self.timeouts = 0
        self.lag_max = 0
        self.btn.irq(lambda p: self.flag.set(), Pin.IRQ_FALLING)

    async def blink(self):
        while True:
            if self.running:
                self.led.toggle()
            else:
                self.led.off()
            await asyncio.sleep_ms(self.period_ms // 2)

    async def knob(self):
        avg = self.pot.read_u16()
        while True:
            avg += (self.pot.read_u16() - avg) / 4      # 지수 이동 평균 (10장)
            self.period_ms = 100 + int(avg / 65535 * 900)
            await asyncio.sleep_ms(50)

    async def button(self):
        while True:
            await self.flag.wait()
            await asyncio.sleep_ms(30)
            if self.btn.value() == 0:
                self.running = not self.running
                print("깜빡임", "켬" if self.running else "멈춤")
                while self.btn.value() == 0:
                    await asyncio.sleep_ms(10)

    async def read_sensor(self):
        """느리고 가끔 응답하지 않는 센서를 흉내 낸다."""
        await asyncio.sleep_ms(random.choice((50, 80, 120, 1000)))
        return 20 + random.getrandbits(4) / 4

    async def sensor(self):
        while True:
            try:
                self.temp = await asyncio.wait_for_ms(self.read_sensor(), SENSOR_TIMEOUT_MS)
            except asyncio.TimeoutError:
                self.timeouts += 1              # 이번 값은 버리고 다음 주기에 다시
            await asyncio.sleep_ms(500)

    async def lag(self):
        """이벤트 루프가 얼마나 늦게 차례를 돌려주는지 잰다."""
        while True:
            t0 = time.ticks_ms()
            await asyncio.sleep_ms(10)
            self.lag_max = max(self.lag_max, time.ticks_diff(time.ticks_ms(), t0) - 10)

    async def report(self):
        while True:
            await asyncio.sleep(2)
            print("주기 {}ms, 온도 {}, 시간 초과 {}회, 최대 지연 {}ms".format(
                self.period_ms, self.temp, self.timeouts, self.lag_max))
            self.lag_max = 0

    async def run(self):
        for coro in (self.blink(), self.knob(), self.button(), self.sensor(), self.lag()):
            asyncio.create_task(coro)
        await self.report()


def handle_exception(loop, context):
    print("태스크 오류:", context["exception"])     # 23장에서는 로그 파일에 남긴다


async def main():
    asyncio.get_event_loop().set_exception_handler(handle_exception)
    await App().run()


try:
    asyncio.run(main())
finally:
    asyncio.new_event_loop()
    Pin(LED_PIN, Pin.OUT, value=0)
