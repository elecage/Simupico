# ch08_drift.py — sleep 방식과 기준 시각 방식의 드리프트를 비교한다
import time

PERIOD_MS = 100
N = 50


def work():
    """매 주기마다 하는 일 (약 3ms 걸린다고 가정)."""
    time.sleep_ms(3)


# 방식 1: 일을 한 뒤 주기만큼 쉰다
start = time.ticks_ms()
for i in range(N):
    work()
    time.sleep_ms(PERIOD_MS)
t1 = time.ticks_diff(time.ticks_ms(), start)

# 방식 2: 기준 시각을 주기만큼 옮기고, 그때까지 기다린다
start = time.ticks_ms()
next_at = start
for i in range(N):
    work()
    next_at = time.ticks_add(next_at, PERIOD_MS)
    wait = time.ticks_diff(next_at, time.ticks_ms())
    if wait > 0:
        time.sleep_ms(wait)
t2 = time.ticks_diff(time.ticks_ms(), start)

print(f"목표 {N * PERIOD_MS} ms")
print(f"방식 1 (일 + sleep)   : {t1} ms  → {t1 - N * PERIOD_MS} ms 밀림")
print(f"방식 2 (기준 시각)     : {t2} ms  → {t2 - N * PERIOD_MS} ms 밀림")
