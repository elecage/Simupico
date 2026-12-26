# finetune.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""현장 재학습 (35.1절). 33장 tinynn 모델의 마지막 층만 새 사용자의 예시로 다시 학습한다 (미세 조정).

hidden(model, feat) : 표준화 → 마지막 층 앞까지 계산한 값 (마지막 층의 입력). 앞쪽 층은 바꾸지 않는다
Head(dense)         : 마지막 층(int8이면 실수로 되돌린다)을 학습할 수 있게 실수 배열로 들고 있다
  train(H, Y)       : 확률적 경사 하강법으로 교차 엔트로피 손실을 줄인다. 에포크마다 평균 손실을 돌려준다
  layer()           : tinynn 모델 파일의 층 형식 {"w", "b", "act"}
"""
import math
from array import array


def hidden(model, feat):
    x = model.x
    for i in range(len(x)):
        x[i] = (feat[i] - model.mean[i]) / model.std[i]
    for layer in model.layers[:-1]:
        x = layer.forward(x)
    return array("f", x)                    # 다음 계산이 덮어쓰지 않게 복사한다


class Head:
    def __init__(self, dense):
        self.n_in, self.n_out = dense.n_in, dense.n_out
        self.w = array("f", [0.0] * (self.n_in * self.n_out))
        for j in range(self.n_out):
            s = dense.scale[j] if dense.scale is not None else 1.0
            for i in range(self.n_in):
                self.w[j * self.n_in + i] = dense.w[j * self.n_in + i] * s   # int8 → 실수
        self.b = array("f", dense.b)
        self.p = array("f", [0.0] * self.n_out)

    def prob(self, h):
        z, n = self.p, self.n_in
        for j in range(self.n_out):
            acc = self.b[j]
            for i in range(n):
                acc += self.w[j * n + i] * h[i]
            z[j] = acc
        m = max(z)
        s = 0.0
        for j in range(self.n_out):
            z[j] = math.exp(z[j] - m)
            s += z[j]
        for j in range(self.n_out):
            z[j] /= s
        return z

    def train(self, H, Y, epochs=30, lr=0.05):
        """H: 마지막 층의 입력 목록, Y: 정답 번호 목록. 예시 하나마다 가중치를 조금씩 옮긴다."""
        hist = []
        n = self.n_in
        for _ in range(epochs):
            loss = 0.0
            for h, y in zip(H, Y):
                p = self.prob(h)
                loss -= math.log(p[y] + 1e-9)
                for j in range(self.n_out):
                    g = p[j] - (1.0 if j == y else 0.0)     # 손실의 기울기 (softmax + 교차 엔트로피)
                    if g == 0.0:
                        continue
                    k = j * n
                    for i in range(n):
                        self.w[k + i] -= lr * g * h[i]
                    self.b[j] -= lr * g
            hist.append(loss / len(H))
        return hist

    def layer(self):
        n = self.n_in
        return {"w": [list(self.w[j * n:(j + 1) * n]) for j in range(self.n_out)],
                "b": list(self.b), "act": "none"}
