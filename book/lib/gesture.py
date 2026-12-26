# gesture.py — 보드의 /lib 폴더에 저장
"""손 제스처 인식 (32장). 창 하나 → 특징 → 정수 특징 → 모델 → 라벨.

Gesture(meta, model) : Colab에서 만든 gesture_model.json과 gesture_trees.csv를 읽는다
Gesture.predict(ch)  : 채널 6개(features.channels의 결과) → (라벨, 득표율)
Smoother             : 창마다 나오는 결과를 모아 제스처 한 번에 사건 한 번만 낸다 (후처리)
"""
import json
from array import array
import features
import trees


class Gesture:
    def __init__(self, meta="/gesture_model.json", model="/gesture_trees.csv"):
        with open(meta) as f:
            m = json.load(f)
        self.labels = m["labels"]
        self.scale = m["scale"]             # 특징마다 곱할 배율 (실수 → 16비트 정수)
        self.fs = m["fs"]
        self.model = trees.load(model)
        self.native = not isinstance(self.model, trees.Model)
        self.x = array("h", [0] * len(self.scale))
        self.out = array("f", [0.0] * len(self.labels))

    def quantize(self, feat):
        x = self.x
        for i, v in enumerate(feat):
            q = round(v * self.scale[i])
            x[i] = 32767 if q > 32767 else (-32768 if q < -32768 else q)    # 포화
        return x

    def predict(self, ch):
        self.model.predict(self.quantize(features.extract(ch, self.fs)), self.out)
        best = 0
        for i in range(1, len(self.out)):
            if self.out[i] > self.out[best]:
                best = i
        return self.labels[best], self.out[best]


class Smoother:
    """최근 n개 창의 다수결과 신뢰도 임계값으로 결과를 안정시킨다.
    같은 제스처가 이어지면 처음 한 번만 알리고, rest(정지)를 지나야 다시 알린다."""

    def __init__(self, n=3, threshold=0.8, rest="still"):
        self.n = n
        self.threshold = threshold
        self.rest = rest
        self.hist = []
        self.last = rest

    def update(self, label, prob):
        if prob < self.threshold:
            label = self.rest               # 확신이 낮으면 정지로 본다
        self.hist.append(label)
        if len(self.hist) > self.n:
            self.hist.pop(0)
        best = max(self.hist, key=self.hist.count)
        if self.hist.count(best) * 2 <= self.n:
            return None                     # 과반이 없으면 판단을 미룬다
        if best == self.last:
            return None
        self.last = best
        return None if best == self.rest else best
