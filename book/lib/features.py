# features.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""손 제스처 특징 추출 (31장). 마이크로파이썬과 CPython에서 같은 계산을 한다.

channels(buf, n, a_lsb, g_lsb) : 30장의 원시 버퍼(6채널 교대 저장) → 채널별 실수 배열 6개
time_features(x)               : 평균, 표준편차, 피크 대 피크, 영교차율
fft(re, im)                    : 고속 푸리에 변환 (기수 2, 제자리 계산)
spectrum(x)                    : 진폭 스펙트럼 (평균 제거 → 해닝 창 → 영 채우기 → FFT)
extract(ch, fs)                : 특징 벡터 (NAMES와 같은 순서)
SlidingWindow                  : 계속 들어오는 샘플을 겹치는 창으로 자른다
"""
import math
from array import array

AXES = ("ax", "ay", "az", "gx", "gy", "gz")
NFFT = 256                                  # 200개를 256개로 영 채우기
BANDS = ((0.5, 2.0), (2.0, 4.0), (4.0, 8.0))   # 대역 에너지를 구할 주파수 구간(Hz)


def _names():
    n = []
    for a in AXES:
        n += [a + "_mean", a + "_std", a + "_ptp", a + "_zcr"]
    for m in ("amag", "gmag"):
        n += [m + "_mean", m + "_std", m + "_ptp", m + "_fpeak"]
        n += ["{}_band{}".format(m, i + 1) for i in range(len(BANDS))]
    return n


NAMES = _names()                            # 특징 38개의 이름


def channels(buf, n, a_lsb, g_lsb):
    """원시 값(ax, ay, az, gx, gy, gz가 교대로 저장된 배열)을 g와 °/s의 채널별 배열로 나눈다."""
    out = []
    for c in range(6):
        s = a_lsb if c < 3 else g_lsb
        x = array("f", [0.0] * n)
        for k in range(n):
            x[k] = buf[k * 6 + c] / s
        out.append(x)
    return out


def magnitude(x, y, z):
    """세 축을 합친 크기. 보드를 어느 방향으로 쥐어도 같은 값이 된다."""
    return array("f", [math.sqrt(x[k] * x[k] + y[k] * y[k] + z[k] * z[k]) for k in range(len(x))])


def time_features(x):
    n = len(x)
    m = sum(x) / n
    var = 0.0
    lo = hi = x[0]
    zc = 0
    prev = x[0] - m
    for k in range(n):
        d = x[k] - m
        var += d * d
        if x[k] < lo:
            lo = x[k]
        if x[k] > hi:
            hi = x[k]
        if k and (d >= 0) != (prev >= 0):
            zc += 1                         # 평균선을 가로지른 횟수
        prev = d
    std = math.sqrt(var / n)                # 모표준편차 (n으로 나눈다)
    return m, std, hi - lo, zc / (n - 1)


_tw = {}


def _twiddles(n):
    t = _tw.get(n)
    if t is None:
        t = (array("f", [math.cos(-2 * math.pi * k / n) for k in range(n // 2)]),
             array("f", [math.sin(-2 * math.pi * k / n) for k in range(n // 2)]))
        _tw[n] = t                          # 한 번 계산해 두고 다시 쓴다
    return t


def fft(re, im):
    """re, im(길이 2의 거듭제곱)을 제자리에서 푸리에 변환한다."""
    n = len(re)
    j = 0
    for i in range(1, n):                   # 1단계: 비트 역순으로 자리 바꾸기
        bit = n >> 1
        while j & bit:
            j ^= bit
            bit >>= 1
        j |= bit
        if i < j:
            re[i], re[j] = re[j], re[i]
            im[i], im[j] = im[j], im[i]
    cos_t, sin_t = _twiddles(n)
    size = 2
    while size <= n:                        # 2단계: 나비 연산을 log2(n)번 되풀이
        half = size // 2
        step = n // size
        for start in range(0, n, size):
            k = 0
            for i in range(start, start + half):
                j = i + half
                wr, wi = cos_t[k], sin_t[k]
                tr = wr * re[j] - wi * im[j]
                ti = wr * im[j] + wi * re[j]
                re[j] = re[i] - tr
                im[j] = im[i] - ti
                re[i] += tr
                im[i] += ti
                k += step
        size *= 2


def spectrum(x, n=NFFT):
    """진폭 스펙트럼 |X(f)|. 칸 i의 주파수는 i × fs / n."""
    L = len(x)
    m = sum(x) / L
    re = array("f", [0.0] * n)
    im = array("f", [0.0] * n)
    wsum = 0.0
    for k in range(L):
        w = 0.5 - 0.5 * math.cos(2 * math.pi * k / (L - 1))    # 해닝 창(Hann window)
        re[k] = (x[k] - m) * w              # 평균(직류 성분)을 빼고 창을 곱한다
        wsum += w
    fft(re, im)
    g = 2 / wsum                            # 사인파의 진폭이 그대로 나오게 맞춘다
    return array("f", [g * math.sqrt(re[i] * re[i] + im[i] * im[i]) for i in range(n // 2 + 1)])


def _band(sp, lo, hi, fs, n):
    a = int(math.ceil(lo * n / fs))
    b = int(math.ceil(hi * n / fs))
    return sum(sp[i] * sp[i] for i in range(a, b))


def extract(ch, fs=100):
    """채널 6개 → 특징 38개 (NAMES 순서)."""
    f = []
    for x in ch:
        f.extend(time_features(x))
    for x in (magnitude(ch[0], ch[1], ch[2]), magnitude(ch[3], ch[4], ch[5])):
        mu, sd, ptp, _ = time_features(x)
        sp = spectrum(x)
        lo = int(math.ceil(BANDS[0][0] * NFFT / fs))     # 0.5Hz보다 느린 변화는 보지 않는다
        peak = lo
        for i in range(lo + 1, len(sp)):
            if sp[i] > sp[peak]:
                peak = i
        f += [mu, sd, ptp, peak * fs / NFFT]
        for lo, hi in BANDS:
            f.append(_band(sp, lo, hi, fs, NFFT))
    return f


class SlidingWindow:
    """hop개씩 들어오는 샘플(채널 교대 저장)을 size개짜리 창으로 모은다. 창이 차면 True."""

    def __init__(self, nch, size, hop):
        self.nch = nch
        self.size = size
        self.hop = hop
        self.buf = array("h", [0] * (nch * size))
        self.count = 0

    def push(self, block):
        n = len(block)                      # hop × nch
        keep = len(self.buf) - n
        self.buf[0:keep] = self.buf[n:]     # 오래된 hop개를 버리고 앞으로 당긴다
        self.buf[keep:] = block             # 새 hop개를 뒤에 붙인다
        self.count = min(self.size, self.count + n // self.nch)
        return self.count == self.size
