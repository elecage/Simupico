# agent/guard.py — LLM을 부르기 전의 문지기: 하루 토큰 한도와 질문 간격 (46.6절)
import time


class Guard:
    def __init__(self, daily_tokens=200_000, min_gap_s=5):
        self.daily_tokens = daily_tokens    # 하루에 쓸 수 있는 토큰. 넘으면 다음 날까지 LLM을 부르지 않는다
        self.min_gap_s = min_gap_s          # 같은 사람이 이보다 자주 물으면 거절
        self.day = None
        self.used = 0
        self.last = {}

    def _today(self):
        return int(time.time() // 86400)    # NTP로 맞춘 UTC 날짜 (24.4절)

    def check(self, chat):
        """LLM을 불러도 되면 None, 안 되면 사용자에게 보낼 이유."""
        d = self._today()
        if d != self.day:
            self.day, self.used = d, 0
        if self.used >= self.daily_tokens:
            return "오늘 쓸 수 있는 LLM 사용량({}토큰)을 다 썼다. /status, /rules, /stop은 계속 쓸 수 있다".format(
                self.daily_tokens)
        now = time.ticks_ms()
        t = self.last.get(chat)
        if t is not None and time.ticks_diff(now, t) < self.min_gap_s * 1000:
            return "{}초에 한 번만 물을 수 있다".format(self.min_gap_s)
        self.last[chat] = now
        return None

    def spend(self, tokens):
        self.used += tokens
