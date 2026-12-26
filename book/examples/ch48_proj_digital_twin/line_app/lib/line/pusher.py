# line/pusher.py — 서보 팔로 불량품을 벨트 밖으로 민다 (48.4절). 기다리지 않는 상태 기계
"""fire()는 팔을 내밀고 바로 돌아온다. update()를 자주 부르면 정한 시각에 팔을 거둔다.
팔이 아직 돌아오지 않았을 때 fire()를 부르면 False (배출 실패로 보고한다)."""
import time


class Pusher:
    def __init__(self, servo, cfg, rest=0, out=70, back_ms=150):
        self.sv = servo                 # 17장의 Servo
        self.c = cfg
        self.rest = rest
        self.out = out
        self.back_ms = back_ms          # 팔이 돌아오는 데 걸리는 시간
        self.t_back = None              # 팔을 거둘 시각
        self.t_free = time.ticks_ms()   # 다음 배출이 가능한 시각
        self.sv.angle(rest)

    def busy(self, now=None):
        now = time.ticks_ms() if now is None else now
        return time.ticks_diff(now, self.t_free) < 0

    def fire(self):
        now = time.ticks_ms()
        if self.busy(now):
            return False
        self.sv.angle(self.out)
        hold = self.c["push_ms"] + self.c["push_hold_ms"]
        self.t_back = time.ticks_add(now, hold)
        self.t_free = time.ticks_add(now, hold + self.back_ms)
        return True

    def update(self):
        if self.t_back is not None and time.ticks_diff(time.ticks_ms(), self.t_back) >= 0:
            self.sv.angle(self.rest)
            self.t_back = None
