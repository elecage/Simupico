# ch35_knn_limit.py — 예시 수에 따른 kNN 판단 시간과 RAM, 가득 찼을 때 오래된 예시를 바꾸는 동작을 확인한다
import gc
import random
import time
import knn

DIM = 38
LABELS = ("still", "knock", "twist", "circle")
x = [random.uniform(-3, 3) for _ in range(DIM)]

print("예시 수  RAM(바이트)  판단 시간(ms)")
for n in (20, 50, 100, 200, 400):
    gc.collect()
    free = gc.mem_free()
    m = knn.KNN(DIM, k=3, capacity=n)
    for i in range(n):
        m.add([random.uniform(-3, 3) for _ in range(DIM)], LABELS[i % 4])
    m.fit_scale()
    gc.collect()
    used = free - gc.mem_free()
    t0 = time.ticks_us()
    for _ in range(5):
        m.predict(x)
    print("{:6d}  {:10d}  {:12.1f}".format(n, used, time.ticks_diff(time.ticks_us(), t0) / 5000))
    del m

m = knn.KNN(DIM, k=3, capacity=8)           # 가득 차면 같은 라벨의 가장 오래된 예시를 바꾼다
for i in range(10):
    m.add([float(i)] * DIM, LABELS[i % 2])
    print("{}번째 추가 ({}): {}".format(i + 1, LABELS[i % 2], ["{}{}".format(l[0], int(m.data[j * DIM])) for j, l in enumerate(m.labels)]))
