# tempalarm/logic.py — 하드웨어와 관계없는 판단 (PC에서도 실행된다)


class MovingAverage:
    """최근 n개 값의 평균."""

    def __init__(self, n=8):
        self.n = n
        self.values = []

    def add(self, x):
        self.values.append(x)
        if len(self.values) > self.n:
            self.values.pop(0)
        return sum(self.values) / len(self.values)


class Hysteresis:
    """high 이상이면 켜고, high - band 이하로 내려가야 끈다. 경계에서 깜빡이지 않는다."""

    def __init__(self, high, band):
        self.high = high
        self.low = high - band
        self.on = False

    def update(self, x):
        """상태가 바뀌면 "on" 또는 "off", 그대로면 None."""
        if not self.on and x >= self.high:
            self.on = True
            return "on"
        if self.on and x <= self.low:
            self.on = False
            return "off"
        return None


class MinMax:
    def __init__(self):
        self.min = None
        self.max = None

    def add(self, x):
        self.min = x if self.min is None else min(self.min, x)
        self.max = x if self.max is None else max(self.max, x)
