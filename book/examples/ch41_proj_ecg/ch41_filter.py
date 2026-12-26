# ch41_filter.py — 원신호와 거른 신호를 함께 플로터로 본다
from machine import ADC
import micropython
import time
from sampler import Sampler
from ecg import Cleaner                         # 41장 (iir.py가 /lib에 있어야 한다)

micropython.alloc_emergency_exception_buf(100)
FS, N = 250, 50
ecg = ADC(26)


def read1(buf, k):
    buf[k] = ecg.read_u16() >> 4


clean = Cleaner(FS, mains=60)                   # 우리나라 전원은 60Hz
s = Sampler(read1, channels=1, n=N, rate=FS, hard=True)
s.start()
first = True
while True:
    buf = s.get()
    if buf is None:
        time.sleep_ms(2)
        continue
    if first:
        clean.reset(buf[0])
        first = False
    for v in buf:
        print(v - 2048, int(clean(v)))          # 두 값을 한 줄에: 플로터에 선 두 개
