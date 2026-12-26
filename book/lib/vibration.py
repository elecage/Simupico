# vibration.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 features()를 같은 파일로 쓴다
"""진동 측정과 특징 (34장). N20 기어드 모터처럼 모터 축은 빠르고(수백 Hz) 출력축은 느린(수 Hz) 장치용.

Vibration(imu)         : MPU6050의 FIFO로 가속도 3축을 1kHz로 모은다. 샘플 시각은 센서의 클럭이 정한다.
  read(out, n)         : FIFO를 비우고 새로 n개를 모아 out(array "h", 3n칸, x, y, z 교대)에 넣는다
features(buf, n, lsb)  : 원시 값 → 특징 12개 (NAMES 순서)
  rms_x, rms_y, rms_z  : 축마다 평균(중력)을 뺀 진동의 RMS (g)
  low                  : 16개씩 평균 낸(약 30Hz 이하) 진동의 RMS, 세 축 합 (g). 출력축(바퀴)의 흔들림
  crest, kurt          : RMS가 가장 큰 축의 파고율(최대 절댓값 / RMS)과 첨도(4제곱 평균 / RMS⁴)
  fpeak                : 세 축 전력 스펙트럼의 합이 가장 큰 주파수 (Hz, 20Hz 이상)
  band1 ~ band5        : BANDS 구간의 진동 에너지 (log10, g²)
스펙트럼은 SEG개씩 끊은 구간마다 FFT를 해서 평균한다 (웰치 방법).
"""
import math
from array import array
try:
    import time
    from micropython import const
except ImportError:                         # CPython (Colab, PC)
    const = lambda v: v
from features import fft

FS = 1000                                   # 샘플링 주파수 (Hz)
N = 1024                                    # 창 하나의 샘플 수 (1.024초: 출력축이 2바퀴 넘게 돈다)
SEG = 256                                   # FFT 크기. 창 하나를 4구간으로 나눈다
LOW = 16                                    # 저주파 특징: 16개씩 평균 (62.5Hz로 줄이기)
BANDS = ((20, 60), (60, 120), (120, 200), (200, 300), (300, 500))     # Hz
NAMES = ["rms_x", "rms_y", "rms_z", "low", "crest", "kurt", "fpeak"] + ["band{}".format(i + 1) for i in range(len(BANDS))]

_SMPLRT_DIV = const(0x19)
_CONFIG = const(0x1A)
_FIFO_EN = const(0x23)
_INT_STATUS = const(0x3A)
_USER_CTRL = const(0x6A)
_FIFO_COUNT_H = const(0x72)
_FIFO_R_W = const(0x74)


class FifoOverflow(Exception):
    pass


class Vibration:
    def __init__(self, imu):
        self.i2c = imu.i2c
        self.addr = imu.addr
        self.lsb = imu.a_lsb                # LSB/g (±4g이면 8192)
        self._w(_CONFIG, 0)                 # DLPF 0: 가속도 대역폭 260Hz, 내부 샘플링 8kHz
        self._w(_SMPLRT_DIV, 7)             # 8kHz / (1 + 7) = 1kHz
        self._raw = bytearray(0)
        self._cnt = bytearray(2)

    def _w(self, reg, val):
        self.i2c.writeto_mem(self.addr, reg, bytes((val,)))

    def _count(self):
        self.i2c.readfrom_mem_into(self.addr, _FIFO_COUNT_H, self._cnt)
        return (self._cnt[0] << 8) | self._cnt[1]

    def read(self, out, n=N):
        need = 6 * n                        # 샘플 하나 = 가속도 3축 × 2바이트
        if len(self._raw) != need:
            self._raw = bytearray(need)
        mv = memoryview(self._raw)
        self._w(_USER_CTRL, 0x04)           # FIFO를 끄고 비운다 (FIFO_RESET)
        self._w(_FIFO_EN, 0x08)             # FIFO에 넣을 값: 가속도 3축만
        self.i2c.readfrom_mem(self.addr, _INT_STATUS, 1)   # 지난 넘침 표시를 지운다
        self._w(_USER_CTRL, 0x40)           # FIFO 켜기: 이제부터 1ms마다 6바이트씩 쌓인다
        got = 0
        while got < need:
            c = self._count()
            if c >= 1024:
                raise FifoOverflow("FIFO 넘침: 더 자주 읽어야 한다")
            c -= c % 6                      # 샘플 단위로만 읽는다
            c = min(c, need - got)
            if c:
                self.i2c.readfrom_mem_into(self.addr, _FIFO_R_W, mv[got:got + c])
                got += c
            else:
                time.sleep_ms(10)           # 10ms면 60바이트. 1024바이트(170ms)까지 여유가 있다
        self._w(_USER_CTRL, 0x00)           # 다 모았으면 FIFO를 끈다
        r = self._raw
        for k in range(3 * n):
            v = (r[2 * k] << 8) | r[2 * k + 1]
            out[k] = v - 65536 if v > 32767 else v
        return out


_win = {}


def _hann(n):
    w = _win.get(n)
    if w is None:
        w = array("f", [0.5 - 0.5 * math.cos(2 * math.pi * k / (n - 1)) for k in range(n)])
        _win[n] = w
    return w


def features(buf, n=N, lsb=8192, fs=FS, seg=SEG):
    """buf: x, y, z 원시 값이 교대로 저장된 배열 (3n칸). n은 seg의 배수."""
    w = _hann(seg)
    nseg = n // seg
    g = (2 / sum(w)) ** 2 / nseg            # 사인파 진폭 A의 전력이 A²이 되게 맞추고, 구간 수로 평균
    power = array("f", [0.0] * (seg // 2 + 1))
    re = array("f", [0.0] * seg)
    im = array("f", [0.0] * seg)
    rms = []
    stat = []
    low2 = 0.0
    for c in range(3):
        m = 0
        for k in range(c, 3 * n, 3):
            m += buf[k]
        m /= n                              # 이 창의 평균 = 중력 성분
        s2 = s4 = peak = 0.0
        for k in range(n):
            d = (buf[3 * k + c] - m) / lsb  # g 단위의 진동
            d2 = d * d
            s2 += d2
            s4 += d2 * d2
            if d2 > peak:
                peak = d2
        r = math.sqrt(s2 / n)
        rms.append(r)
        stat.append((r, math.sqrt(peak), s4 / n))
        for b in range(0, n, LOW):          # 16개 평균: 모터 축의 빠른 진동은 지워지고 느린 흔들림만 남는다
            a = 0
            for k in range(b, b + LOW):
                a += buf[3 * k + c]
            a = (a / LOW - m) / lsb
            low2 += a * a
        for s in range(nseg):               # 구간마다 해닝 창을 곱해 FFT
            o = s * seg
            ms = 0
            for k in range(o, o + seg):
                ms += buf[3 * k + c]
            ms /= seg
            for k in range(seg):
                re[k] = (buf[3 * (o + k) + c] - ms) / lsb * w[k]
                im[k] = 0.0
            fft(re, im)
            for i in range(seg // 2 + 1):
                power[i] += g * (re[i] * re[i] + im[i] * im[i])
    r, peak, m4 = max(stat)                 # RMS가 가장 큰 축
    crest = peak / r if r > 0 else 0.0
    kurt = m4 / (r ** 4) if r > 0 else 0.0
    lo = int(math.ceil(BANDS[0][0] * seg / fs))
    top = lo
    for i in range(lo + 1, len(power)):
        if power[i] > power[top]:
            top = i
    f = rms + [math.sqrt(low2 / (n // LOW)), crest, kurt, top * fs / seg]
    for a, b in BANDS:
        e = 0.0
        for i in range(int(math.ceil(a * seg / fs)), min(int(math.ceil(b * seg / fs)), len(power))):
            e += power[i]
        f.append(math.log10(e + 1e-9))      # 에너지는 수십 배씩 달라지므로 로그로
    return f
