# ch32_benchmark.py — 창 하나를 처리하는 단계마다 시간과 메모리가 얼마나 드는지 잰다
# 31장의 test_signal.csv와 이 장의 모델 파일들을 보드의 루트(/)에 올려 둔다
import gc
import time
from array import array
import features
import trees
from gesture import Gesture

N = 10                                      # 10번 되풀이해 평균을 낸다

cols = [array("f") for _ in range(6)]
with open("/test_signal.csv") as f:
    f.readline()
    for line in f:
        for c, v in enumerate(line.split(",")):
            cols[c].append(float(v))

gc.collect()
free0 = gc.mem_free()
g = Gesture()
gc.collect()
print("모델과 준비물이 쓰는 RAM: {}바이트".format(free0 - gc.mem_free()))


def measure(name, fn):
    gc.collect()
    t0 = time.ticks_us()
    for _ in range(N):
        r = fn()
    pad = " " * (16 - len(name) - sum(1 for c in name if ord(c) > 0x1100))   # 한글은 두 칸
    print(name + pad + "{:8.2f}ms".format(time.ticks_diff(time.ticks_us(), t0) / N / 1000))
    return r


feat = measure("특징 38개", lambda: features.extract(cols))
x = measure("정수 변환", lambda: g.quantize(feat))
measure("추론 (C)" if g.native else "추론 (파이썬)", lambda: g.model.predict(x, g.out))
if g.native:
    py = trees.Model("/gesture_trees.csv")
    measure("추론 (파이썬)", lambda: py.predict(x, g.out))
