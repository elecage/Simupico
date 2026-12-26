# stats.py — 같은 계산(평균, RMS, 최대-최소)을 여섯 가지로 구현한다 (38장). 보드의 루트(/)에 저장
from array import array
from micropython import const
import math
import micropython

VREF = 3.3                      # ADC 기준 전압
FULL = 4095                     # 12비트 최댓값


# ① 기본: 전압 리스트를 만들고 실수로 계산한다 (38.1~38.2절 기본 예제)
def stats_basic(samples):
    volts = [s * VREF / FULL for s in samples]
    mean = sum(volts) / len(volts)
    acc = 0
    for v in volts:
        acc += (v - mean) ** 2
    rms = math.sqrt(acc / len(volts))
    return mean, rms, max(volts) - min(volts)


# ② 정수 계산, 지역 변수, const, 할당 없음 (38.2절 개선 예제)
_SCALE = const(4095)

def stats_int(buf):
    n = len(buf)
    s = 0
    lo = 4095
    hi = 0
    for x in buf:               # 1차: 합, 최솟값, 최댓값
        s += x
        if x < lo:
            lo = x
        if x > hi:
            hi = x
    mean = s // n
    acc = 0
    for x in buf:               # 2차: 평균에서 벗어난 정도의 제곱 합
        d = x - mean
        acc += d * d
    k = VREF / _SCALE           # 전압 변환은 마지막에 한 번
    m = s / n
    var = acc / n - (m - mean) ** 2       # 정수 평균을 쓴 만큼 보정
    return m * k, math.sqrt(var) * k, (hi - lo) * k


# ③ ②를 네이티브 코드로 (38.3절)
@micropython.native
def stats_native(buf):
    n = len(buf)
    s = 0
    lo = 4095
    hi = 0
    for x in buf:
        s += x
        if x < lo:
            lo = x
        if x > hi:
            hi = x
    mean = s // n
    acc = 0
    for x in buf:
        d = x - mean
        acc += d * d
    k = VREF / _SCALE
    m = s / n
    var = acc / n - (m - mean) ** 2
    return m * k, math.sqrt(var) * k, (hi - lo) * k


# ④ 바이퍼: 기계어 정수(32비트)와 포인터 (38.3절)
@micropython.viper
def _sums_viper_bad(buf, n: int, mean: int):
    p = ptr16(buf)
    s = 0
    lo = 4095
    hi = 0
    acc = 0
    for i in range(n):
        x = p[i]
        s += x
        if x < lo:
            lo = x
        if x > hi:
            hi = x
        d = x - mean
        acc += d * d            # 32비트를 넘으면 조용히 넘친다
    return (s, lo, hi, uint(acc))


def stats_viper_bad(buf, mean_hint):
    n = len(buf)
    s, lo, hi, acc = _sums_viper_bad(buf, n, mean_hint)
    m = s / n
    var = acc / n - (m - mean_hint) ** 2
    k = VREF / FULL
    return m * k, math.sqrt(var) * k, (hi - lo) * k


_SHIFT = const(6)               # 블록 = 2⁶ = 64개. 64 × 4095² < 2³²: 블록 하나의 제곱 합은 넘치지 않는다
_MAX_N = const(4096)
_blocks = array("I", bytearray(4 * (_MAX_N >> _SHIFT)))     # 미리 할당 (블록 64개)


@micropython.viper
def _sums_viper(buf, n: int, mean: int, out):
    p = ptr16(buf)
    o = ptr32(out)              # 블록마다의 제곱 합
    s = 0
    lo = 4095
    hi = 0
    for i in range(n):
        x = p[i]
        s += x
        if x < lo:
            lo = x
        if x > hi:
            hi = x
        d = x - mean
        j = i >> _SHIFT
        o[j] = o[j] + d * d
    return (s, lo, hi)


def stats_viper(buf, mean_hint):
    """mean_hint: 대략의 평균(예: 2048이나 직전 평균). 제곱 합의 기준점으로 쓴다."""
    n = len(buf)
    if n > _MAX_N:
        raise ValueError("samples > 4096")
    for i in range(len(_blocks)):
        _blocks[i] = 0
    s, lo, hi = _sums_viper(buf, n, mean_hint, _blocks)
    acc = sum(_blocks)          # 파이썬 정수로 더하면 넘치지 않는다
    m = s / n
    var = acc / n - (m - mean_hint) ** 2
    k = VREF / FULL
    return m * k, math.sqrt(var) * k, (hi - lo) * k


# ⑤ C 네이티브 모듈 (38.4절). faststats.mpy가 없으면 None
try:
    import faststats
except ImportError:
    faststats = None


def stats_c(buf):
    s, var, lo, hi = faststats.sums(buf)
    n = len(buf)
    k = VREF / FULL
    return s / n * k, math.sqrt(var) * k, (hi - lo) * k


# ⑥ 펌웨어에 넣은 사용자 C 모듈 (38.4절). cstats가 들어간 펌웨어가 아니면 None
try:
    import cstats
except ImportError:
    cstats = None


def stats_cmod(buf):
    return cstats.stats(buf, VREF, FULL)
