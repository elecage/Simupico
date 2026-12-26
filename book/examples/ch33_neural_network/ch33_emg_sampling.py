# ch33_emg_sampling.py — 근전도 3채널을 1kHz로 읽으며 특징을 계산하고, 샘플 간격이 고른지 확인한다
# 전극을 몸에 붙이지 않은 상태에서 USB로 시험한다 (배선과 샘플링 확인용)
from machine import ADC
import micropython
import time
import emg
from sampler import Sampler

micropython.alloc_emergency_exception_buf(100)   # 하드 인터럽트에서 난 오류를 보여 주기 위한 버퍼
HARD = False                                # 개선: True로 바꾼다
RATE, N = 1000, 100                         # 1kHz, 0.1초(100개)마다 버퍼 하나
a0, a1, a2 = ADC(26), ADC(27), ADC(28)


def read3(buf, k):
    buf[k] = a0.read_u16() >> 4             # read_u16()은 0~65535로 늘린 값. 12비트(0~4095)로 되돌린다
    buf[k + 1] = a1.read_u16() >> 4
    buf[k + 2] = a2.read_u16() >> 4


s = Sampler(read3, channels=3, n=N, rate=RATE, hard=HARD)
s.start()
blocks = 0
while blocks < 100:                         # 10초
    buf = s.get()
    if buf is None:
        time.sleep_ms(1)
        continue
    blocks += 1
    f = emg.extract(buf, 3, N)              # 실시간 분류처럼 블록마다 특징을 계산한다
    if blocks % 10 == 0:
        print("RMS {:6.1f} {:6.1f} {:6.1f}".format(f[1], f[6], f[11]))
s.stop()
print("하드 인터럽트" if HARD else "소프트 콜백", "- 샘플 간격 최소 {}µs, 최대 {}µs, 놓친 버퍼 {}개".format(
    s.gap_min, s.gap_max, s.overruns))
