# ch23_mem_leak.py — 기록을 리스트에 계속 쌓으면 결국 MemoryError로 멈춘다
import gc
import time

history = []                                # 지난 측정값을 모두 보관 (끝없이 커진다)
gc.collect()
print("시작 여유 메모리: {}KB".format(gc.mem_free() // 1024))
n = 0
try:
    while True:
        history.append("{} {:.2f}".format(time.ticks_ms(), 20 + n % 50 / 10))
        n += 1
        if n % 2000 == 0:
            print("{}개, 여유 {}KB".format(n, gc.mem_free() // 1024))
except MemoryError:
    history = None                          # 먼저 메모리를 돌려받는다 (메모리가 없으면 출력도 못 한다)
    gc.collect()
    print("MemoryError: {}개에서 멈춤".format(n))
