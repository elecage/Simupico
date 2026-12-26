# sampler.py — 보드의 /lib 폴더에 저장
"""하드웨어 타이머로 정해진 주기마다 센서를 읽어 버퍼에 모은다 (30.2절).

버퍼 두 개를 번갈아 쓴다. 타이머가 한 버퍼를 채우는 동안 프로그램은 다른 버퍼를 처리한다.
read_into(buf, k) : buf의 k번째 칸부터 채널 수만큼 값을 넣는 함수 (예: MPU6050.read_raw)
get()             : 다 찬 버퍼가 있으면 돌려주고, 없으면 None
hard=True         : 타이머 콜백을 하드 인터럽트로 실행한다 (33.5절, 1kHz 이상).
                    read_into는 메모리를 할당하지 않아야 한다
"""
from machine import Timer
import array
import time


class Sampler:
    def __init__(self, read_into, channels, n, rate=100, hard=False):
        self.read_into = read_into
        self.hard = hard
        self.ch = channels
        self.n = n                          # 버퍼 하나에 담을 샘플 수
        self.rate = rate
        self.bufs = (array.array("h", bytes(2 * channels * n)),
                     array.array("h", bytes(2 * channels * n)))
        self.fill = 0                       # 지금 채우는 버퍼 번호
        self.idx = 0                        # 그 버퍼의 다음 샘플 번호
        self.ready = None                   # 다 찬 버퍼 번호
        self.overruns = 0                   # 프로그램이 가져가기 전에 다음 버퍼가 찬 횟수
        self.gap_min = 1 << 30
        self.gap_max = 0
        self._t = 0
        self.timer = None

    def start(self):
        self.idx = 0
        self.ready = None
        self._t = 0
        self.timer = Timer(freq=self.rate, callback=self._tick, hard=self.hard)

    def stop(self):
        if self.timer:
            self.timer.deinit()
            self.timer = None

    def _tick(self, t):
        now = time.ticks_us()
        if self._t:
            gap = time.ticks_diff(now, self._t)
            if gap < self.gap_min:
                self.gap_min = gap
            if gap > self.gap_max:
                self.gap_max = gap
        self._t = now
        self.read_into(self.bufs[self.fill], self.idx * self.ch)
        self.idx += 1
        if self.idx == self.n:
            if self.ready is not None:
                self.overruns += 1          # 앞 버퍼를 아직 처리하지 못했다
            self.ready = self.fill
            self.fill ^= 1
            self.idx = 0

    def get(self):
        r = self.ready
        if r is None:
            return None
        self.ready = None
        return self.bufs[r]
