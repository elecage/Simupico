# scope/measure.py — 파형에서 전압, 주파수, 듀티, 주파수 성분을 잰다 (45.3절)
"""값은 ADC 원값(0~4095)으로 받고, 결과는 볼트와 Hz로 돌려준다. PC에서 시험한다."""
import math
from array import array
import features                     # 31장: fft()

LSB = 3.3 / 4095


def analog(x, start, n, rate, lsb=LSB):
    lo, hi, s, s2 = 4095, 0, 0, 0
    for i in range(start, start + n):
        v = x[i]
        if v < lo:
            lo = v
        if v > hi:
            hi = v
        s += v
        s2 += v * v
    mean = s / n
    out = {"vmin": lo * lsb, "vmax": hi * lsb, "vpp": (hi - lo) * lsb, "mean": mean * lsb,
           "rms": math.sqrt(s2 / n) * lsb, "freq": None, "duty": None}
    if hi - lo < 20:                # 진폭이 ADC 20칸(약 16mV)보다 작으면 주기를 재지 않는다
        return out
    mid = (lo + hi) / 2
    h = (hi - lo) / 10              # 이력 폭: 진폭의 10% (트리거와 같은 원리)
    rises, armed = [], False
    for i in range(start, start + n):
        v = x[i]
        if v < mid - h:
            armed = True
        elif armed and v >= mid:
            rises.append(i)
            armed = False
    if len(rises) >= 2:
        span = rises[-1] - rises[0]
        out["freq"] = (len(rises) - 1) * rate / span
        hi_n = 0
        for i in range(rises[0], rises[-1]):
            if x[i] >= mid:
                hi_n += 1
        out["duty"] = hi_n / span
    return out


def peak(x, start, rate, nfft=1024):
    """해닝 창을 씌운 FFT에서 가장 큰 주파수 성분 (Hz)과 그 칸 번호."""
    re = array("f", bytes(4 * nfft))
    im = array("f", bytes(4 * nfft))
    m = 0
    for i in range(nfft):
        m += x[start + i]
    m /= nfft
    for i in range(nfft):
        w = 0.5 - 0.5 * math.cos(2 * math.pi * i / nfft)
        re[i] = (x[start + i] - m) * w
    features.fft(re, im)
    best, k = 0.0, 1
    for i in range(1, nfft // 2):
        p = re[i] * re[i] + im[i] * im[i]
        if p > best:
            best, k = p, i
    if best == 0:
        return None, None
    d = 0.0                         # 이웃 두 칸으로 꼭짓점을 보간한다 (칸 사이의 주파수)
    if 1 < k < nfft // 2 - 1:
        a = math.sqrt(re[k - 1] ** 2 + im[k - 1] ** 2)
        b = math.sqrt(best)
        c = math.sqrt(re[k + 1] ** 2 + im[k + 1] ** 2)
        if a - 2 * b + c != 0:
            d = 0.5 * (a - c) / (a - 2 * b + c)
    return (k + d) * rate / nfft, k
