# filters.py — 보드의 /lib 폴더에 저장
"""측정값의 잡음을 줄이는 필터 (10.6절)."""


def read_average(adc, n=16):
    """ADC를 n번 읽어 평균한 read_u16 값을 돌려준다."""
    total = 0
    for _ in range(n):
        total += adc.read_u16()
    return total // n


class MovingAverage:
    """최근 n개 값의 평균. 값이 들어올 때마다 갱신한다."""

    def __init__(self, n=8):
        self.n = n
        self.buf = [0] * n
        self.i = 0          # 다음에 덮어쓸 위치
        self.count = 0      # 지금까지 들어온 값의 수 (최대 n)
        self.total = 0

    def update(self, x):
        self.total += x - self.buf[self.i]     # 가장 오래된 값을 빼고 새 값을 더함
        self.buf[self.i] = x
        self.i = (self.i + 1) % self.n
        if self.count < self.n:
            self.count += 1
        return self.total / self.count


class Median:
    """최근 n개 값의 중앙값. 튀는 값(스파이크)을 없앤다. n은 홀수로 쓴다."""

    def __init__(self, n=5):
        self.n = n
        self.buf = []

    def update(self, x):
        self.buf.append(x)
        if len(self.buf) > self.n:
            self.buf.pop(0)
        s = sorted(self.buf)
        return s[len(s) // 2]
