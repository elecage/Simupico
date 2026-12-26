# ch31_window_func.py — 창 함수에 따라 스펙트럼 누설이 어떻게 달라지는지 비교한다
import math
from array import array
import features

FS, L, N = 100, 200, 256                    # 100Hz, 2초 창, 256개로 영 채우기
F_BIG, F_SMALL = 3.0, 9.0                   # 큰 성분 3Hz(1g), 작은 성분 9Hz(0.02g)
x = [math.sin(2 * math.pi * F_BIG * k / FS) + 0.02 * math.sin(2 * math.pi * F_SMALL * k / FS)
     for k in range(L)]

WINDOWS = (                                 # 창 함수: 샘플 k(0~L-1)에 곱할 가중치
    ("사각", lambda k: 1.0),
    ("해닝", lambda k: 0.5 - 0.5 * math.cos(2 * math.pi * k / (L - 1))),
    ("해밍", lambda k: 0.54 - 0.46 * math.cos(2 * math.pi * k / (L - 1))),
    ("블랙맨", lambda k: (0.42 - 0.5 * math.cos(2 * math.pi * k / (L - 1))
                         + 0.08 * math.cos(4 * math.pi * k / (L - 1)))),
)


def amp(sp, f):
    """주파수 f 둘레 칸 3개 중 가장 큰 진폭."""
    i = round(f * N / FS)
    return max(sp[i - 1:i + 2])


print("창 함수  3Hz(1g)  6Hz(성분 없음)  9Hz(0.02g)")
for name, wf in WINDOWS:
    re = array("f", [0.0] * N)
    im = array("f", [0.0] * N)
    wsum = 0.0
    for k in range(L):
        w = wf(k)
        re[k] = x[k] * w
        wsum += w
    features.fft(re, im)
    sp = [2 / wsum * math.sqrt(re[i] * re[i] + im[i] * im[i]) for i in range(N // 2 + 1)]
    pad = " " * (8 - 2 * len(name))         # 한글은 한 글자가 두 칸이다
    print(name + pad + "{:7.3f}     {:9.4f}       {:8.4f}".format(amp(sp, F_BIG), amp(sp, 6.0), amp(sp, F_SMALL)))
