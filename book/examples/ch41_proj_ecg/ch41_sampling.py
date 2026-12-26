# ch41_sampling.py — 하드웨어 타이머로 250Hz를 정확히 지키며 읽는다 (30장의 Sampler)
from machine import ADC
import micropython
import time
from sampler import Sampler

micropython.alloc_emergency_exception_buf(100)
FS, N = 250, 50                                 # 0.2초(50개)마다 버퍼 하나
ecg = ADC(26)


def read1(buf, k):                              # 타이머 인터럽트 안에서 실행된다: 할당하지 않는다
    buf[k] = ecg.read_u16() >> 4


s = Sampler(read1, channels=1, n=N, rate=FS, hard=True)
s.start()
t0 = time.ticks_ms()
blocks = 0
while blocks < 50:                              # 10초
    buf = s.get()
    if buf is None:
        time.sleep_ms(2)
        continue
    blocks += 1
    for v in buf:
        print(v)                                # 플로터용 (print가 늦어도 샘플링 간격은 그대로다)
s.stop()
dt = time.ticks_diff(time.ticks_ms(), t0) / 1000
print("샘플 {}개 / {:.2f}초 = {:.1f}Hz, 간격 {}~{}µs, 처리 못 한 버퍼 {}".format(
    blocks * N, dt, blocks * N / dt, s.gap_min, s.gap_max, s.overruns))
