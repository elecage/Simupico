# ch23_mem_safe.py — 미리 잡은 버퍼를 다시 쓰고, 메모리를 주기적으로 살핀다
import gc
import time
import array

N = 600                                     # 최근 600개만 보관 (1초마다면 10분)
GC_EVERY_MS = 1000

hist = array.array("f", [0.0] * N)          # 시작할 때 한 번만 잡는다
head = 0
count = 0
line = bytearray(32)                        # 출력할 글자를 담을 버퍼도 재사용

gc.collect()
gc.threshold(gc.mem_free() // 4)            # 여유의 1/4을 새로 잡을 때마다 자동으로 정리
low = gc.mem_free()
t_gc = time.ticks_ms()
t0 = time.ticks_ms()
while time.ticks_diff(time.ticks_ms(), t0) < 20_000:
    v = 20 + (count % 50) / 10
    hist[head] = v                          # 새 객체를 만들지 않고 칸만 바꾼다
    head = (head + 1) % N
    count += 1
    if time.ticks_diff(time.ticks_ms(), t_gc) > GC_EVERY_MS:
        t_gc = time.ticks_ms()
        gc.collect()                        # 시간 여유가 있을 때 정리한다
        low = min(low, gc.mem_free())
    time.sleep_ms(1)

avg = sum(hist) / min(count, N)
print("{}번 측정, 최근 평균 {:.2f}, 여유 메모리 최저 {}KB".format(count, avg, low // 1024))
