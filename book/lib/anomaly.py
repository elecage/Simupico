# anomaly.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""이상 감지 (34장). 정상 데이터만으로 기준을 만들고, 기준에서 벗어난 정도를 이상 점수로 낸다.

ZScore(nfeat)     : 특징마다 평균과 표준편차를 온라인으로 구한다 (34.2절)
  add(x)          : 정상 창 하나를 기준에 더한다
  score(x)        : 가장 큰 |z| = |x - 평균| / 표준편차
                    표준편차가 0에 가까운 특징(한 속도에서 늘 같은 fpeak 등)은 평균의 1%를 바닥값으로 쓴다
KMeans(m)         : 정상 데이터의 군집 중심(PC에서 학습)까지의 거리 (34.3절)
  score(x)        : (가장 가까운 중심까지의 거리, 그 군집 번호). 표준화한 공간에서 잰다
load(path)        : 모델 파일(JSON) → KMeans
Alarm(k, n)       : 최근 n개 창 중 k개 이상이 이상이면 경보 (34.5절)
"""
import json
import math


class ZScore:
    def __init__(self, nfeat):
        self.n = 0
        self.mean = [0.0] * nfeat
        self._m2 = [0.0] * nfeat            # 편차 제곱의 합

    def add(self, x):
        """웰퍼드(Welford) 방법: 데이터를 저장하지 않고 평균과 분산을 갱신한다."""
        self.n += 1
        for i in range(len(x)):
            d = x[i] - self.mean[i]
            self.mean[i] += d / self.n
            self._m2[i] += d * (x[i] - self.mean[i])

    def std(self, i):
        return math.sqrt(self._m2[i] / self.n) if self.n else 0.0

    def score(self, x):
        z = 0.0
        for i in range(len(x)):
            s = max(self.std(i), 0.01 * abs(self.mean[i]) + 1e-6)
            v = abs(x[i] - self.mean[i]) / s
            if v > z:
                z = v
        return z


class KMeans:
    def __init__(self, m):
        self.names = m["names"]
        self.mean = m["mean"]
        self.std = m["std"]
        self.centers = m["centers"]         # 군집 k개의 중심 (표준화한 값)
        self.threshold = m["threshold"]
        self._z = [0.0] * len(self.mean)

    def score(self, x):
        z = self._z
        for i in range(len(z)):
            z[i] = (x[i] - self.mean[i]) / self.std[i]
        best, idx = 1e30, -1
        for j, c in enumerate(self.centers):
            d = 0.0
            for i in range(len(z)):
                e = z[i] - c[i]
                d += e * e
            if d < best:
                best, idx = d, j
        return math.sqrt(best), idx


def load(path):
    with open(path) as f:
        return KMeans(json.load(f))


class Alarm:
    def __init__(self, k=3, n=5):
        self.k = k
        self.hist = [0] * n                 # 최근 n개 창의 판정 (1 = 이상)
        self.i = 0
        self.on = False

    def update(self, anomalous):
        self.hist[self.i] = 1 if anomalous else 0
        self.i = (self.i + 1) % len(self.hist)
        self.on = sum(self.hist) >= self.k
        return self.on
