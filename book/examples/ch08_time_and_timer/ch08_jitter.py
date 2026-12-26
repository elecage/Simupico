# ch08_jitter.py — 타이머 콜백 간격의 지터를 측정한다 (소프트·하드 비교)
from machine import Timer
import array
import time

PERIOD_MS = 10
N = 200


def measure(hard):
    stamps = array.array("i", [0] * N)    # 미리 만든 배열
    idx = 0

    def cb(t):
        nonlocal idx
        if idx < N:
            stamps[idx] = time.ticks_us()  # 하드 콜백에서도 안전 (할당 없음)
            idx += 1

    tim = Timer(mode=Timer.PERIODIC, period=PERIOD_MS, callback=cb, hard=hard)
    while idx < N:
        sum(range(2000))                  # 메인이 바쁜 상황을 흉내 냄
    tim.deinit()

    gaps = [time.ticks_diff(stamps[i + 1], stamps[i]) for i in range(N - 1)]
    print(f"{'하드' if hard else '소프트'}: 최소 {min(gaps)} µs, 최대 {max(gaps)} µs")


measure(False)
measure(True)
