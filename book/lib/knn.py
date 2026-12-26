# knn.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""k-최근접 이웃(kNN) 분류 (35.2~35.3절). 예시를 저장하는 것이 곧 학습이다.

KNN(dim, k, capacity) : 특징 dim개짜리 예시를 capacity개까지 실수 배열 하나에 담는다
  add(x, label)       : 예시 하나를 더한다. 가득 차면 그 라벨의 가장 오래된 예시를 바꾼다
  fit_scale()         : 저장한 예시로 특징마다 평균과 표준편차를 구해 표준화에 쓴다
  auto_threshold(q)   : 예시마다 같은 라벨의 가장 가까운 이웃까지 거리, 그중 가장 큰 값 × q → 이보다 멀면 "모름"
  predict(x)          : (라벨 또는 None, 가장 가까운 거리, 득표율)
  save(path) / load(path) : 머리말(JSON 한 줄) + 실수 배열(이진). 임시 파일에 쓰고 이름을 바꾼다
"""
import json
import math
import os
from array import array

VERSION = 1


class KNN:
    def __init__(self, dim, k=3, capacity=100):
        self.dim, self.k, self.capacity = dim, k, capacity
        self.data = array("f", bytes(4 * dim * capacity))     # 예시 전체를 한 배열에 (4바이트 × dim × capacity)
        self.labels = []
        self.mean = None                    # None이면 표준화하지 않는다
        self.inv = None                     # 1 / 표준편차
        self.threshold = None               # None이면 "모름"으로 거르지 않는다
        self._z = array("f", [0.0] * dim)

    def __len__(self):
        return len(self.labels)

    def add(self, x, label):
        n = len(self.labels)
        if n < self.capacity:
            i = n
            self.labels.append(label)
        else:                               # 가득 찼다: 같은 라벨의 가장 오래된 예시 자리에 쓴다
            i = self.labels.index(label) if label in self.labels else 0
            self.labels.pop(i)
            self.labels.append(label)
            d = self.dim                    # 뒤의 예시를 한 칸씩 당기고 맨 끝에 넣는다
            for j in range(i * d, (self.capacity - 1) * d):
                self.data[j] = self.data[j + d]
            i = self.capacity - 1
        o = i * self.dim
        for j in range(self.dim):
            self.data[o + j] = x[j]

    def fit_scale(self):
        n, d = len(self.labels), self.dim
        self.mean = array("f", [0.0] * d)
        self.inv = array("f", [0.0] * d)
        for j in range(d):
            s = s2 = 0.0
            for i in range(n):
                v = self.data[i * d + j]
                s += v
                s2 += v * v
            m = s / n
            var = max(s2 / n - m * m, 0.0)
            self.mean[j] = m
            self.inv[j] = 1 / (math.sqrt(var) + 1e-6)

    def _dist2(self, z, i, limit):
        """예시 i까지의 거리 제곱. limit을 넘으면 더 계산하지 않는다."""
        d, o = self.dim, i * self.dim
        s = 0.0
        if self.mean is None:
            for j in range(d):
                e = z[j] - self.data[o + j]
                s += e * e
                if s > limit:
                    break
        else:
            m, inv = self.mean, self.inv
            for j in range(d):
                e = z[j] - (self.data[o + j] - m[j]) * inv[j]
                s += e * e
                if s > limit:
                    break
        return s

    def _prep(self, x):
        z = self._z
        for j in range(self.dim):
            z[j] = x[j] if self.mean is None else (x[j] - self.mean[j]) * self.inv[j]
        return z

    def neighbors(self, x, skip=-1):
        """가장 가까운 k개의 (거리 제곱, 번호). skip번 예시는 뺀다."""
        z = self._prep(x)
        best = []                           # 거리 순으로 정렬된 k개
        for i in range(len(self.labels)):
            if i == skip:
                continue
            limit = best[-1][0] if len(best) == self.k else 1e30
            s = self._dist2(z, i, limit)
            if s < limit:
                best.append((s, i))
                best.sort()
                if len(best) > self.k:
                    best.pop()
        return best

    def predict(self, x):
        best = self.neighbors(x)
        votes = {}
        for s, i in best:
            votes[self.labels[i]] = votes.get(self.labels[i], 0) + 1
        top = max(votes.values())
        for s, i in best:                   # 동점이면 더 가까운 쪽
            if votes[self.labels[i]] == top:
                label = self.labels[i]
                break
        dist = math.sqrt(best[0][0])
        if self.threshold is not None and dist > self.threshold:
            label = None                    # 등록한 어떤 예시와도 멀다: 모르는 동작
        return label, dist, top / len(best)

    def auto_threshold(self, q=1.0):
        """예시마다 같은 라벨의 가장 가까운 다른 예시까지 거리를 재고, 그중 가장 큰 값 × q."""
        far = 0.0
        for i in range(len(self.labels)):
            x = self.data[i * self.dim:(i + 1) * self.dim]
            z = self._prep(x)
            near = 1e30
            for j in range(len(self.labels)):
                if j != i and self.labels[j] == self.labels[i]:
                    near = min(near, self._dist2(z, j, near))
            if near < 1e30:
                far = max(far, math.sqrt(near))
        self.threshold = far * q
        return self.threshold

    def save(self, path):
        head = {"v": VERSION, "dim": self.dim, "k": self.k, "labels": self.labels, "threshold": self.threshold,
                "mean": list(self.mean) if self.mean else None, "inv": list(self.inv) if self.inv else None}
        tmp = path + ".tmp"
        with open(tmp, "wb") as f:
            f.write(json.dumps(head).encode() + b"\n")       # 머리말: 사람이 읽을 수 있는 한 줄
            f.write(memoryview(self.data)[:len(self.labels) * self.dim])    # 실수 배열 그대로 (4바이트씩)
        os.rename(tmp, path)                # 다 쓴 뒤에 이름을 바꾼다 (23.4절)


def load(path, capacity=100):
    with open(path, "rb") as f:
        head = json.loads(f.readline())
        if head["v"] != VERSION:
            raise ValueError("파일 형식 버전이 다르다")
        m = KNN(head["dim"], head["k"], max(capacity, len(head["labels"])))
        n = len(head["labels"])
        f.readinto(memoryview(m.data)[:n * m.dim])
    m.labels = head["labels"]
    m.threshold = head["threshold"]
    if head["mean"]:
        m.mean = array("f", head["mean"])
        m.inv = array("f", head["inv"])
    return m
