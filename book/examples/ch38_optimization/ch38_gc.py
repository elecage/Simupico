# ch38_gc.py — 할당이 많은 함수를 되풀이할 때 쓰레기 수집이 끼어드는 호출을 찾는다
import gc
import time
from signal_data import make_samples
import stats

FN = stats.stats_basic          # 비교: stats.stats_int
REPEAT = 50

buf = make_samples()
gc.collect()
normal, with_gc = [], []
for _ in range(REPEAT):
    free0 = gc.mem_free()
    t0 = time.ticks_us()
    FN(buf)
    dt = time.ticks_diff(time.ticks_us(), t0)
    (with_gc if gc.mem_free() > free0 else normal).append(dt)    # 여유 메모리가 늘었다 = 수집이 있었다

def avg(xs):
    return sum(xs) // len(xs) if xs else 0

print("{}번 중 수집이 끼인 호출 {}번".format(REPEAT, len(with_gc)))
print("수집 없음: 평균 {}µs, 수집 있음: 평균 {}µs, 최대 {}µs".format(
    avg(normal), avg(with_gc), max(with_gc) if with_gc else 0))
