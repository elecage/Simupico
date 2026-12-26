# ch31_dft.py — 정의대로 계산하는 이산 푸리에 변환(DFT). 256개에 얼마나 걸리는가
import math
import time

N, FS = 256, 100
x = [math.sin(2 * math.pi * 5 * k / FS) for k in range(N)]     # 5Hz 사인파


def dft(x):
    n = len(x)
    mag = []
    for f in range(n // 2 + 1):             # 주파수 칸마다
        re = im = 0.0
        for k in range(n):                  # 모든 샘플과 곱해 더한다: n × n번
            a = 2 * math.pi * f * k / n
            re += x[k] * math.cos(a)
            im -= x[k] * math.sin(a)
        mag.append(math.sqrt(re * re + im * im) * 2 / n)
    return mag


t0 = time.ticks_ms()
mag = dft(x)
dt = time.ticks_diff(time.ticks_ms(), t0)
peak = max(range(1, len(mag)), key=lambda i: mag[i])
print("DFT {}개: {}ms, 가장 큰 칸 {} = {:.2f}Hz, 진폭 {:.2f}".format(N, dt, peak, peak * FS / N, mag[peak]))
