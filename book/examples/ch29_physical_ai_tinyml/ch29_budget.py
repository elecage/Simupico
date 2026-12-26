# ch29_budget.py — 피코 2 W가 1초에 할 수 있는 계산량과 쓸 수 있는 메모리를 잰다
import array
import gc
import micropython
import os
import time

N = 20_000                                  # 반복 횟수


def bench(name, fn):
    gc.collect()
    t0 = time.ticks_us()
    fn(N)
    us = time.ticks_diff(time.ticks_us(), t0) / N
    print("{:6.2f}µs  초당 {:>9.0f}회  {}".format(us, 1e6 / us, name))
    return us


def mac_float(n):                           # 곱하고 더하기 (실수)
    w, x, acc = 0.5, 1.25, 0.0
    for _ in range(n):
        acc += w * x


def mac_int(n):                             # 곱하고 더하기 (정수)
    w, x, acc = 3, 5, 0
    for _ in range(n):
        acc += w * x


def mac_array(n):                           # 신경망처럼 배열에서 꺼내 곱하고 더하기
    w = array.array("f", [0.5] * 64)
    x = array.array("f", [1.25] * 64)
    acc = 0.0
    for i in range(n):
        acc += w[i & 63] * x[i & 63]


@micropython.viper
def mac_viper(n: int):                      # 기계어로 번역한 정수 계산 (38장)
    w, x, acc = 3, 5, 0
    for _ in range(n):
        acc += w * x


print("== 계산 속도 (곱셈-덧셈 1회)")
f = bench("실수", mac_float)
bench("정수", mac_int)
a = bench("실수 배열", mac_array)
bench("정수 viper", mac_viper)

print("== 메모리")
gc.collect()
print("힙 여유 {}KB / 사용 {}KB".format(gc.mem_free() // 1024, gc.mem_alloc() // 1024))


def heap_used(p, q):
    gc.collect()
    before = gc.mem_alloc()
    for _ in range(100):
        y = p * q                           # 결과가 실수면 계산할 때마다 힙에 자리를 잡는다
    return gc.mem_alloc() - before


print("곱셈 100번에 쓴 힙: 실수 {}바이트, 정수 {}바이트".format(heap_used(0.5, 1.25), heap_used(3, 5)))
st = os.statvfs("/")
print("플래시 여유 {}KB".format(st[0] * st[3] // 1024))

print("== 모델 크기별 추론 시간 어림 (실수 배열 기준)")
MODELS = (("결정 트리 (깊이 8)", 8), ("신경망 30-16-4", 30 * 16 + 16 * 4),
          ("kNN 100개 x 특징 30", 100 * 30), ("신경망 300-64-10", 300 * 64 + 64 * 10))
for name, macs in MODELS:
    print("{:6}회 → {:7.2f}ms  {}".format(macs, macs * a / 1000, name))
