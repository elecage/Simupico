# speed/doppler.py — I/Q 샘플에서 프레임마다 가장 강한 움직임의 속도와 방향을 찾는다 (47.2~47.4절)
"""buf: I, Q, I, Q, … (ADC 원값). 하드웨어를 쓰지 않으므로 PC에서 시험한다.

d = Doppler(nfft=256, fs=32000)          # fs: 채널 하나의 샘플 속도
peaks = d.frame(buf, k)                  # k번째 쌍부터 nfft쌍: [(속도 [m/s](+ 다가옴, − 멀어짐), 신호 대 잡음비 [dB])]
d.frame_real(buf, k)                     # 기본 예제: I 채널만 (방향을 모른다)
"""
import math
from array import array
import features                     # 31장: fft(re, im)
from speed.config import HZ_PER_MPS


class Doppler:
    def __init__(self, nfft=256, fs=32000, vmin=5.0, skew=True, gain=1.0, phase=0.0):
        self.n = nfft
        self.fs = fs
        self.vmin = vmin
        self.skew = skew                    # Q는 I보다 1/(2fs) 늦게 잰다 (라운드로빈). True면 보정
        self.set_cal(gain, phase)
        self.win = array("f", [0.5 - 0.5 * math.cos(2 * math.pi * i / nfft) for i in range(nfft)])
        self.re = array("f", bytes(4 * nfft))
        self.im = array("f", bytes(4 * nfft))
        self.p = array("f", bytes(4 * nfft))
        self.mps = fs / nfft / HZ_PER_MPS   # FFT 칸 하나의 속도 [m/s]
        # Q 시각 보정용 회전: 칸 kk(부호 있는 번호 f)마다 e^(−jπf/n). 프레임마다 cos/sin을 다시 구하지 않도록 미리 만든다
        self.rc = array("f", [math.cos(-math.pi * (k if k < nfft // 2 else k - nfft) / nfft) for k in range(nfft)])
        self.rs = array("f", [math.sin(-math.pi * (k if k < nfft // 2 else k - nfft) / nfft) for k in range(nfft)])

    def set_cal(self, gain, phase):
        """Q 채널의 상대 이득과 위상 오차(라디안). imbalance.py가 잰다 (47.3절)."""
        self.g = gain
        self.sp = math.sin(phase)
        self.cp = math.cos(phase)

    def _load(self, buf, k, use_q):
        """k번째 쌍부터 n쌍을 평균을 빼고 해닝 창을 씌워 re(I), im(Q)에 넣는다."""
        n, re, im, w = self.n, self.re, self.im, self.win
        mi = mq = 0
        for i in range(n):
            mi += buf[2 * (k + i)]
            mq += buf[2 * (k + i) + 1]
        mi /= n
        mq /= n
        for i in range(n):
            re[i] = (buf[2 * (k + i)] - mi) * w[i]
            im[i] = (buf[2 * (k + i) + 1] - mq) * w[i] if use_q else 0.0

    def _fft(self, use_q):
        """복소 FFT. use_q이면 칸마다 Q의 시각 차이와 이득·위상 차이를 보정한다 (47.3절).
        Z[k] = FFT(I + jQ)에서 I와 Q의 스펙트럼을 나눈다: XI = (Z[k] + Z*[-k])/2, XQ = (Z[k] − Z*[-k])/2j.
        Q는 I보다 1/(2fs) 늦게 쟀으므로 XQ에 e^(−j2πf/(2fs))를 곱하면 I와 같은 시각이 된다."""
        n, re, im = self.n, self.re, self.im
        features.fft(re, im)
        if not use_q:
            return
        g, sp, cp = self.g, self.sp, self.cp
        for k in range(n // 2 + 1):
            m = (n - k) % n
            ar, ai, br, bi = re[k], im[k], re[m], im[m]
            for kk, zr, zi, wr, wi in ((k, ar, ai, br, bi), (m, br, bi, ar, ai)):
                xir, xii = (zr + wr) / 2, (zi - wi) / 2          # I의 스펙트럼
                xqr, xqi = (zi + wi) / 2, (wr - zr) / 2          # Q의 스펙트럼
                if self.skew:                                    # −2π · (f·fs/n) · 1/(2fs) = −πf/n 회전
                    c, s = self.rc[kk], self.rs[kk]
                    xqr, xqi = xqr * c - xqi * s, xqr * s + xqi * c
                xqr, xqi = (xqr / g - xir * sp) / cp, (xqi / g - xii * sp) / cp
                if kk == k:
                    nk = (xir - xqi, xii + xqr)                  # Z = XI + j·XQ
                else:
                    nm = (xir - xqi, xii + xqr)
            re[k], im[k] = nk
            if m != k:
                re[m], im[m] = nm

    def _peaks(self, signed, most=3):
        """세기 순으로 봉우리 most개: [(속도 [m/s], 신호 대 잡음비 [dB])]. 느린 성분(vmin 미만)은 뺀다."""
        n, re, im, p = self.n, self.re, self.im, self.p
        self._fft(signed)
        for i in range(n):
            p[i] = re[i] * re[i] + im[i] * im[i]
        floor = sorted(p)[n // 2]                     # 중앙값 = 잡음 바닥
        if floor <= 0:
            return []
        kmin = max(1, int(self.vmin / self.mps + 0.5))
        found = []
        for i in range(n):
            j = i if i < n // 2 else i - n             # 칸 번호 → 부호 있는 주파수 칸
            if abs(j) < kmin or (not signed and j < 0):
                continue
            a, b, c = p[(i - 1) % n], p[i], p[(i + 1) % n]
            if b > a and b >= c:                       # 이웃보다 큰 칸 = 봉우리
                found.append((b, i, j, a, c))
        found.sort(reverse=True)
        out = []
        for b, i, j, a, c in found[:most]:
            d = 0.0
            if a > 0 and c > 0:                        # 로그 크기로 꼭짓점 보간
                la, lb, lc = math.log(a), math.log(b), math.log(c)
                den = la - 2 * lb + lc
                if den != 0:
                    d = 0.5 * (la - lc) / den
            out.append(((j + d) * self.mps, 10 * math.log10(b / floor)))
        return out

    def frame(self, buf, k, most=3):
        """k번째 쌍부터 nfft쌍. 세기 순 봉우리 [(속도 [m/s](+ 다가옴, − 멀어짐), 신호 대 잡음비 [dB])]."""
        self._load(buf, k, True)
        return self._peaks(True, most)

    def frame_real(self, buf, k, most=3):
        """기본 예제: I만 쓴다. +f와 −f가 같은 크기라 양수 쪽만 보고, 방향은 모른다."""
        self._load(buf, k, False)
        return self._peaks(False, most)

    def spectrum(self, buf, k, use_q=True):
        """그림과 화면용: 칸마다 세기(dB). 0번 칸이 가운데(0m/s)에 오도록 돌려 준다."""
        self._load(buf, k, use_q)
        self._fft(use_q)
        n = self.n
        out = []
        for i in range(n):
            j = (i + n // 2) % n
            out.append(10 * math.log10(self.re[j] ** 2 + self.im[j] ** 2 + 1e-9))
        return out
