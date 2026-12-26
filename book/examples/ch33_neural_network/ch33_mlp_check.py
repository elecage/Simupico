# ch33_mlp_check.py — 실수 모델과 int8 모델을 피코에서 돌려 Colab과 같은 답인지, 얼마나 빠른지 비교한다
# mlp_float.json, mlp_int8.json, mlp_check.csv를 보드의 루트(/)에 올려 둔다
import gc
import time
from array import array
import tinynn

rows = []                                   # (Colab의 실수 모델 답, int8 모델 답, 특징 38개)
with open("/mlp_check.csv") as f:
    f.readline()
    for line in f:
        v = line.split(",")
        rows.append((int(v[0]), int(v[1]), array("f", [float(t) for t in v[2:]])))

model = None
for name, path, col in (("float32", "/mlp_float.json", 0), ("int8", "/mlp_int8.json", 1)):
    model = None                            # 앞 모델을 지우고 RAM을 잰다
    gc.collect()
    free0 = gc.mem_free()
    model = tinynn.load(path)
    gc.collect()
    ram = free0 - gc.mem_free()
    same = 0
    t0 = time.ticks_us()
    for r in rows:
        p = model.predict(r[2])
        best = max(range(len(p)), key=lambda i: p[i])
        same += best == r[col]
    dt = time.ticks_diff(time.ticks_us(), t0) / len(rows)
    print("{:7s}  Colab과 같은 답 {}/{}개  추론 {:6.2f}ms  모델 RAM {}바이트".format(
        name, same, len(rows), dt / 1000, ram))
