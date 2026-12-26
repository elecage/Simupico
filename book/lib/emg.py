# emg.py — 보드의 /lib 폴더에 저장. Colab과 PC에서도 같은 파일을 쓴다
"""근전도(EMG) 특징 (33.5절). 채널마다 시간 영역 특징 5개 (Hudgins 특징 + RMS).

extract(buf, nch, n, thr) : 채널이 교대로 저장된 배열(ch0, ch1, ch2, ch0, ...) → 특징 nch × 5개
  MAV : 평균 절댓값        RMS : 제곱 평균의 제곱근
  WL  : 파형 길이 (이웃한 샘플 차이의 절댓값 합)
  ZC  : 영교차 수          SSC : 기울기 부호 변화 수
ZC와 SSC는 잡음으로 세지 않도록, 변화가 thr(ADC 값)보다 클 때만 센다.
"""
import math

KINDS = ("mav", "rms", "wl", "zc", "ssc")


def names(nch):
    return ["e{}_{}".format(c, k) for c in range(nch) for k in KINDS]


def extract(buf, nch, n, thr=8):
    out = []
    for c in range(nch):
        m = 0
        for k in range(c, n * nch, nch):
            m += buf[k]
        m /= n                              # 이 창의 평균 = 직류 오프셋 (약 VIN/2)
        mav = ss = wl = 0.0
        zc = ssc = 0
        a = buf[c] - m                      # 앞앞 샘플
        b = buf[c + nch] - m                # 앞 샘플
        mav = abs(a) + abs(b)
        ss = a * a + b * b
        wl = abs(b - a)
        if a * b < 0 and abs(a - b) >= thr:
            zc += 1
        for k in range(c + 2 * nch, n * nch, nch):
            x = buf[k] - m
            mav += abs(x)
            ss += x * x
            wl += abs(x - b)
            if x * b < 0 and abs(x - b) >= thr:
                zc += 1                     # 0을 가로질렀다
            if (b - a) * (b - x) > 0 and (abs(b - a) >= thr or abs(b - x) >= thr):
                ssc += 1                    # b가 꼭짓점: 기울기의 부호가 바뀌었다
            a, b = b, x
        out += [mav / n, math.sqrt(ss / n), wl, zc, ssc]
    return out
