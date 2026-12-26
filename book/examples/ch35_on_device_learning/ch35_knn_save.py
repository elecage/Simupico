# ch35_knn_save.py — 예시 N개를 JSON과 이진 파일로 저장·불러오기 하며 크기, 시간, RAM을 비교한다
import gc
import json
import os
import random
import time
import knn

FORMAT = "json"         # 35.3 개선: "bin"
N, DIM = 100, 38
LABELS = ("still", "knock", "twist", "circle")

model = knn.KNN(DIM, capacity=N)
for i in range(N):                          # 크기를 재는 시험이므로 특징은 아무 값이나 넣는다
    model.add([random.uniform(-100, 100) for _ in range(DIM)], LABELS[i % len(LABELS)])
path = "/knn." + FORMAT

t0 = time.ticks_ms()
if FORMAT == "json":
    rows = [list(model.data[i * DIM:(i + 1) * DIM]) for i in range(N)]
    with open(path, "w") as f:
        json.dump({"labels": model.labels, "data": rows}, f)
    del rows
else:
    model.save(path)
print("저장 {}ms, 파일 {}바이트".format(time.ticks_diff(time.ticks_ms(), t0), os.stat(path)[6]))

del model
gc.collect()
free = gc.mem_free()
t0 = time.ticks_ms()
if FORMAT == "json":
    with open(path) as f:
        loaded = json.load(f)
else:
    loaded = knn.load(path, capacity=N)
dt = time.ticks_diff(time.ticks_ms(), t0)
gc.collect()
print("불러오기 {}ms, 늘어난 RAM {}바이트".format(dt, free - gc.mem_free()))
