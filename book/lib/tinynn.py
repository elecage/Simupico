# tinynn.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""작은 신경망(다층 퍼셉트론) 추론 (33장).

load(path)       : Colab이 저장한 모델 파일(JSON)을 읽는다. 실수(float32) 모델과 int8 모델 모두 읽는다
Model.predict(x) : 특징 목록 → 클래스별 확률 (표준화 → 전결합층들 → softmax)

모델 파일: {"labels", "mean", "std", "layers": [{"w" 또는 "wq"+"scale", "b", "act"}, ...]}
  w     : 실수 가중치 [출력][입력]
  wq    : int8 가중치 [출력][입력], scale: 출력마다 배율 (실수 가중치 ≈ wq × scale)
"""
import json
import math
from array import array


class Dense:
    """전결합층: y = act(W·x + b)"""

    def __init__(self, layer):
        self.act = layer["act"]             # "relu" 또는 "none"
        self.b = array("f", layer["b"])
        self.n_out = len(self.b)
        rows = layer["wq"] if "wq" in layer else layer["w"]
        self.n_in = len(rows[0])
        if "wq" in layer:
            self.w = array("b", [v for r in rows for v in r])     # 1바이트 정수
            self.scale = array("f", layer["scale"])
            self.xq = array("b", [0] * self.n_in)
        else:
            self.w = array("f", [v for r in rows for v in r])     # 4바이트 실수
            self.scale = None
        self.y = array("f", [0.0] * self.n_out)

    def forward(self, x):
        if self.scale is None:
            self._float(x)
        else:
            self._int8(x)
        if self.act == "relu":
            y = self.y
            for j in range(self.n_out):
                if y[j] < 0:
                    y[j] = 0.0
        return self.y

    def _float(self, x):
        w, n = self.w, self.n_in
        for j in range(self.n_out):
            acc = self.b[j]
            k = j * n
            for i in range(n):
                acc += w[k + i] * x[i]      # 실수 곱셈-누산
            self.y[j] = acc

    def _int8(self, x):
        m = 0.0
        for v in x:                         # 입력 중 가장 큰 절댓값을 127로 맞춘다 (동적 양자화)
            if abs(v) > m:
                m = abs(v)
        sx = m / 127 if m > 0 else 1.0
        xq = self.xq
        for i in range(self.n_in):
            xq[i] = round(x[i] / sx)
        w, n = self.w, self.n_in
        for j in range(self.n_out):
            acc = 0
            k = j * n
            for i in range(n):
                acc += w[k + i] * xq[i]     # 정수 곱셈-누산
            self.y[j] = acc * self.scale[j] * sx + self.b[j]     # 출력마다 실수 계산은 한 번


class Model:
    def __init__(self, m):
        self.labels = m["labels"]
        self.mean = array("f", m["mean"])
        self.std = array("f", m["std"])
        self.layers = [Dense(layer) for layer in m["layers"]]
        self.x = array("f", [0.0] * len(self.mean))
        self.p = array("f", [0.0] * len(self.labels))
        self.int8 = self.layers[0].scale is not None

    def predict(self, feat):
        x = self.x
        for i in range(len(x)):
            x[i] = (feat[i] - self.mean[i]) / self.std[i]   # 표준화: 학습 때와 같은 평균, 표준편차
        for layer in self.layers:
            x = layer.forward(x)
        return softmax(x, self.p)

    def best(self, feat):
        p = self.predict(feat)
        k = 0
        for i in range(1, len(p)):
            if p[i] > p[k]:
                k = i
        return self.labels[k], p[k]


def softmax(z, out):
    m = max(z)
    s = 0.0
    for i in range(len(z)):
        out[i] = math.exp(z[i] - m)         # 가장 큰 값을 빼서 exp가 넘치지 않게 한다
        s += out[i]
    for i in range(len(z)):
        out[i] /= s
    return out


def load(path):
    with open(path) as f:
        return Model(json.load(f))
