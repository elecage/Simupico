# ch31_fft_speed.py — 신호 길이 N에 따라 DFT와 FFT의 시간 차이가 어떻게 달라지는지 잰다
import math
import time
from array import array
import features

SIZES = (64, 128, 256, 512)                 # 512개 DFT는 보드에서 수 초 걸린다


def dft(x):
    n = len(x)
    for f in range(n // 2 + 1):
        re = im = 0.0
        for k in range(n):
            a = 2 * math.pi * f * k / n
            re += x[k] * math.cos(a)
            im -= x[k] * math.sin(a)


print("   N    DFT(ms)   FFT(ms)   DFT/FFT")
for n in SIZES:
    x = [math.sin(2 * math.pi * 5 * k / 100) for k in range(n)]
    t0 = time.ticks_us()
    dft(x)
    t_dft = time.ticks_diff(time.ticks_us(), t0)
    features.fft(array("f", x), array("f", [0.0] * n))       # 회전 인자 표를 미리 만든다
    re, im = array("f", x), array("f", [0.0] * n)
    t0 = time.ticks_us()
    features.fft(re, im)
    t_fft = time.ticks_diff(time.ticks_us(), t0)
    print("{:5d}  {:8.1f}  {:8.2f}  {:7.0f}배".format(n, t_dft / 1000, t_fft / 1000, t_dft / t_fft))
