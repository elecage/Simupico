# perf.py — 보드의 /lib 폴더에 저장
"""실행 시간과 메모리 할당을 잰다 (38장).

timeit(fn, *args, n=20)  : fn(*args)를 n번 실행해 (최소, 중앙값, 최대) 시간(µs)을 돌려준다
allocated(fn, *args)     : fn(*args)를 한 번 실행하는 동안 힙에서 할당한 바이트 수
"""
import gc
import time


def timeit(fn, *args, n=20):
    gc.collect()                            # 재기 전에 쓰레기를 치워, 재는 도중의 수집을 줄인다
    fn(*args)                               # 첫 실행(캐시, 첫 할당)은 버린다
    times = []
    for _ in range(n):
        t0 = time.ticks_us()
        fn(*args)
        times.append(time.ticks_diff(time.ticks_us(), t0))
    times.sort()
    return times[0], times[n // 2], times[-1]


def allocated(fn, *args):
    gc.collect()
    gc.disable()                            # 수집을 멈춰, 잠깐 쓰고 버린 메모리까지 센다
    try:
        a0 = gc.mem_alloc()
        fn(*args)
        return gc.mem_alloc() - a0
    finally:
        gc.enable()
