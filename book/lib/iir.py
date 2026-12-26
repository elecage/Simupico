# iir.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""2차 IIR 필터(바이쿼드)와 계수 설계 (31.4절).

lowpass(fc, fs), highpass(fc, fs) : 2차 버터워스 필터 계수 ((b0, b1, b2), (a1, a2))
Biquad(coef)                      : 샘플을 하나씩 거르는 필터 (직접형 II 전치 구조)
"""
import math
from array import array


def _design(fc, fs, kind, q=0.7071067811865476):
    """쌍선형 변환으로 만든 2차 필터. q = 1/√2이면 버터워스(통과 대역이 가장 평평하다)."""
    w0 = 2 * math.pi * fc / fs
    c = math.cos(w0)
    alpha = math.sin(w0) / (2 * q)
    if kind == "low":
        b0 = b2 = (1 - c) / 2
        b1 = 1 - c
    else:
        b0 = b2 = (1 + c) / 2
        b1 = -(1 + c)
    a0 = 1 + alpha
    return (b0 / a0, b1 / a0, b2 / a0), (-2 * c / a0, (1 - alpha) / a0)


def lowpass(fc, fs):
    return _design(fc, fs, "low")


def highpass(fc, fs):
    return _design(fc, fs, "high")


class Biquad:
    def __init__(self, coef):
        (self.b0, self.b1, self.b2), (self.a1, self.a2) = coef
        self.z1 = self.z2 = 0.0             # 지난 계산에서 남긴 값 (필터의 상태)

    def reset(self, x0=0.0):
        """입력이 처음부터 x0으로 일정했던 것처럼 상태를 맞춘다. 시작할 때의 과도 응답을 없앤다."""
        y = x0 * (self.b0 + self.b1 + self.b2) / (1 + self.a1 + self.a2)
        self.z1 = y - self.b0 * x0
        self.z2 = self.b2 * x0 - self.a2 * y

    def __call__(self, x):
        y = self.b0 * x + self.z1
        self.z1 = self.b1 * x - self.a1 * y + self.z2
        self.z2 = self.b2 * x - self.a2 * y
        return y

    def run(self, xs):
        return array("f", [self(v) for v in xs])
