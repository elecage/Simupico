# ecg.py — 보드의 /lib 폴더에 저장. PC에서도 같은 파일을 쓴다
"""심전도 처리 (41장). iir.py(31장)의 Biquad를 쓴다.

notch(f0, fs, q)     : 전원 잡음(60Hz) 하나만 깎는 2차 노치 필터 계수
Cleaner(fs, mains)   : 기준선 제거(0.5Hz 고역) + 노치 + 40Hz 저역. 화면과 기록용 파형
QRSDetector(fs)      : 팬-톰킨스 방식을 줄인 R파 검출기. 샘플을 넣으면 R파를 찾은 순간 True (last_r: 위치)
HeartRate()          : R-R 간격으로 심박수(bpm). 범위를 벗어난 간격은 버리고 중앙값을 쓴다
"""
import math
from iir import Biquad, highpass, lowpass


def notch(f0, fs, q=10.0):
    """f0 근처만 깎고 나머지는 통과시킨다. q가 클수록 깎는 폭이 좁다 (폭 ≈ f0 / q)."""
    w0 = 2 * math.pi * f0 / fs
    c = math.cos(w0)
    alpha = math.sin(w0) / (2 * q)
    a0 = 1 + alpha
    return (1 / a0, -2 * c / a0, 1 / a0), (-2 * c / a0, (1 - alpha) / a0)


class Cleaner:
    """보기 위한 파형: 숨쉬기·움직임에 따른 기준선 흔들림과 전원 잡음을 없앤다."""

    def __init__(self, fs, mains=60):
        self.hp = Biquad(highpass(0.5, fs))
        self.nt = Biquad(notch(mains, fs))
        self.lp = Biquad(lowpass(40, fs))

    def reset(self, x0):
        self.hp.reset(x0)                   # 시작할 때 직류 값으로 맞춰 큰 과도 응답을 없앤다
        self.nt.reset(0.0)
        self.lp.reset(0.0)

    def __call__(self, x):
        return self.lp(self.nt(self.hp(x)))


class QRSDetector:
    """R파 검출 (Pan과 Tompkins, 1985의 단계를 줄인 것).

    ① 5~15Hz 대역 통과: QRS의 에너지가 모인 대역만 남긴다 (P파, T파, 기준선, 근육 잡음을 줄인다)
    ② 미분과 제곱: 가파르게 변하는 곳(QRS)을 크게, 양수로 만든다
    ③ 150ms 이동 적분: QRS 하나가 봉우리 하나가 되게 뭉친다
    ④ 적응 문턱: 지금까지의 신호 봉우리와 잡음 봉우리 크기로 문턱을 계속 고친다
    ⑤ 불응기 200ms: 한 번 찾은 뒤 200ms 안의 봉우리는 무시한다
    ⑥ 되짚어 찾기: 평균 R-R 간격의 1.66배가 지나도록 없으면, 그동안 가장 큰 봉우리가
       문턱의 절반을 넘었는지 본다
    ⑦ 다시 배우기: 3초 동안 하나도 찾지 못하면 문턱을 처음부터 다시 정한다
    """

    def __init__(self, fs):
        self.fs = fs
        self.reset()

    def reset(self):
        """처음부터 다시 배운다. 전극을 다시 붙였을 때 부른다."""
        fs = self.fs
        self.bp1 = Biquad(highpass(5, fs))
        self.bp2 = Biquad(lowpass(15, fs))
        self.prev = 0.0
        self.win = [0.0] * max(1, int(0.15 * fs))   # 이동 적분 창
        self.hist = [0.0] * int(0.25 * fs)  # 고역 통과 신호의 최근 0.25초 (R파 위치 찾기)
        self.hi = 0
        self.wi = 0
        self.wsum = 0.0
        self.refractory = int(0.2 * fs)
        self.spk = 0.0                      # 신호(QRS) 봉우리 크기의 추정값
        self.npk = 0.0                      # 잡음 봉우리 크기의 추정값
        self.thr = 0.0
        self.n = 0                          # 지금까지 넣은 샘플 수
        self.last_r = -10 * fs              # 마지막 R파의 샘플 번호
        self.y1 = self.y2 = 0.0             # 이동 적분 출력의 지난 두 값 (봉우리 찾기)
        self.value = 0.0                    # 이동 적분 출력 (그림, 디버깅용)
        self._relearn(0)

    def _relearn(self, n):
        self.learn_end = n + int(2 * self.fs)   # 지금부터 2초 동안 문턱을 정하기 위해 배운다
        self.lmax = 0.0
        self.rrs = []                       # 최근 R-R 간격 (되짚어 찾기의 기준)
        self.cand = 0.0                     # 지난 R파 뒤 문턱을 넘지 못한 가장 큰 봉우리
        self.cand_r = 0
        self.t_ref = self.learn_end         # 시간 초과를 재는 기준 (마지막 R파 또는 배우기 끝)

    def _accept(self, r, peak, w):
        self.spk = w * peak + (1 - w) * self.spk
        rr = r - self.last_r
        if rr < 2 * self.fs:
            self.rrs.append(rr)
            if len(self.rrs) > 8:
                self.rrs.pop(0)
        self.last_r = r
        self.t_ref = self.n
        self.cand = 0.0

    def __call__(self, x):
        n = self.n
        self.n += 1
        if n == 0:
            self.bp1.reset(x)               # 첫 샘플의 직류 값에 맞춘다. 안 하면 시작할 때의 큰 과도 응답을
                                            # QRS로 배워 문턱이 너무 높아진다
        h = self.bp1(x)
        f = self.bp2(h)
        self.hist[self.hi] = h
        self.hi = (self.hi + 1) % len(self.hist)
        d = f - self.prev
        self.prev = f
        s = d * d
        self.wsum += s - self.win[self.wi]
        self.win[self.wi] = s
        self.wi = (self.wi + 1) % len(self.win)
        y = self.wsum / len(self.win)
        self.value = y
        found = False
        if n < self.learn_end:              # 배우는 동안: 가장 큰 값을 기억해 첫 문턱을 정한다
            if y > self.lmax:
                self.lmax = y
            if n == self.learn_end - 1:
                self.spk = 0.5 * self.lmax      # 처음 추정: 신호 봉우리는 최댓값의 절반,
                self.npk = 0.05 * self.lmax     # 잡음 봉우리는 최댓값의 5%
                self.thr = self.npk + 0.25 * (self.spk - self.npk)
        else:
            if self.y1 > self.y2 and self.y1 >= y:      # 바로 전 샘플이 봉우리
                peak = self.y1
                if peak > self.thr:
                    r = self._locate()
                    if r - self.last_r > self.refractory:   # 불응기 안의 봉우리는 무시한다
                        self._accept(r, peak, 0.125)
                        found = True
                else:
                    self.npk = 0.125 * peak + 0.875 * self.npk
                    if peak > self.cand and n - self.last_r > self.refractory:
                        self.cand = peak            # 되짚어 찾기의 후보
                        self.cand_r = self._locate()
                self.thr = self.npk + 0.25 * (self.spk - self.npk)
            gap = n - self.t_ref
            if not found and self.rrs and gap > 1.66 * sum(self.rrs) / len(self.rrs) \
                    and self.cand > 0.5 * self.thr:     # 놓친 R파: 후보를 R파로 받아들인다
                self._accept(self.cand_r, self.cand, 0.25)
                self.thr = self.npk + 0.25 * (self.spk - self.npk)
                found = True
            elif not found and gap > 3 * self.fs:      # 3초 동안 없음: 신호 크기가 크게 바뀌었다
                self._relearn(n + 1)
        self.y2, self.y1 = self.y1, y
        return found

    def _locate(self):
        """이동 적분의 봉우리는 실제 R파보다 늦다. 최근 0.25초의 5Hz 고역 통과 신호에서
        가장 높은 곳을 R파의 샘플 번호로 돌려준다. 전극 RA, LA를 바꿔 붙이면 R파가 아래로 뒤집혀
        이 위치가 틀어진다 (41.7절)."""
        h, k = self.hist, self.hi           # h[k]가 가장 오래된 값
        m = len(h)
        best, bi = h[k], 0
        for i in range(1, m):
            a = h[(k + i) % m]
            if a > best:
                best, bi = a, i
        return self.n - m + bi


class HeartRate:
    """R-R 간격(샘플 수)을 받아 심박수를 낸다."""

    def __init__(self, fs, keep=8, lo=30, hi=200):
        self.fs = fs
        self.keep = keep
        self.rr = []
        self.min_rr = 60 * fs / hi          # 200bpm보다 빠른 간격은 잡음으로 본다
        self.max_rr = 60 * fs / lo          # 30bpm보다 느린 간격은 놓친 R파로 본다
        self.last = None

    def beat(self, n):
        """R파를 찾은 샘플 번호. 받아들인 R-R 간격(초)을 돌려준다. 버리면 None."""
        if self.last is None:
            self.last = n
            return None
        rr = n - self.last
        if rr < self.min_rr:                # 너무 이르다: 잡음으로 보고 이 R파를 없던 것으로 한다
            return None
        self.last = n
        if rr > self.max_rr:                # 너무 늦다: 사이의 R파를 놓쳤다. 간격은 버리고 여기서 다시 잰다
            return None
        self.rr.append(rr)
        if len(self.rr) > self.keep:
            self.rr.pop(0)
        return rr / self.fs

    def bpm(self, now=None):
        """최근 R-R 간격의 중앙값으로 계산한 심박수. 간격이 3개보다 적거나,
        now(지금의 샘플 번호)까지 2초가 넘도록 R파가 없으면 None. 옛 값을 계속 보여 주지 않는다."""
        if len(self.rr) < 3:
            return None
        if now is not None and now - self.last > self.max_rr:
            return None
        s = sorted(self.rr)
        return 60 * self.fs / s[len(s) // 2]

    def clear(self):
        self.rr = []
        self.last = None
