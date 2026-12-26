# ch32_verify.py — 피코의 모델이 Colab(scikit-learn)과 같은 답을 내는지 확인한다
# gesture_trees.csv, gesture_model.json, gesture_check.csv를 보드의 루트(/)에 올려 둔다
import json
import time
from array import array
import trees

with open("/gesture_model.json") as f:
    meta = json.load(f)
labels = meta["labels"]
model = trees.load("/gesture_trees.csv")
print("모델:", "emlearn_trees (C)" if not isinstance(model, trees.Model) else "trees.py (파이썬)")
print("트리 {}개, 결정 노드 {}개, 잎 {}개".format(*trees.capacity("/gesture_trees.csv")))

n = len(meta["names"])                      # 특징 38개
x = array("h", [0] * n)
out = array("f", [0.0] * len(labels))
same = total = 0
t_sum = 0
with open("/gesture_check.csv") as f:
    f.readline()                            # 첫 줄(이름)은 건너뛴다
    for line in f:
        v = line.split(",")
        for i in range(n):
            x[i] = int(v[i + 1])
        t0 = time.ticks_us()
        model.predict(x, out)
        t_sum += time.ticks_diff(time.ticks_us(), t0)
        best = max(range(len(out)), key=lambda i: out[i])
        same += best == int(v[0])
        total += 1
print("Colab과 같은 답 {}/{}개, 추론 한 번 평균 {:.0f}µs".format(same, total, t_sum / total))
