# health.py — 보드의 /lib 폴더에 저장
"""태스크별 건강 확인과 워치독 (23.1절의 Health를 라이브러리로 옮긴 것, 40장).

health = Health()
health.register("measure", 5000)       # 이 태스크는 5초 안에 한 번은 beat()해야 한다
health.beat("measure")                  # 태스크가 한 바퀴를 끝낼 때마다
asyncio.create_task(health.supervise(WDT(timeout=8000), log))
"""
import time


class Health:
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

    async def supervise(self, wdt, log=None, check_ms=1000):
        """모든 태스크가 제때 보고했을 때만 feed()한다. 늦은 태스크는 로그에 남긴다."""
        import asyncio
        reported = False
        while True:
            bad = self.late()
            if bad:
                if log and not reported:
                    log.error("늦은 태스크 {} → 워치독 재시작 예정".format(bad))
                    log.flush()                 # 재시작되기 전에 파일에 남긴다
                    reported = True
            else:
                wdt.feed()
                reported = False
            await asyncio.sleep_ms(check_ms)
