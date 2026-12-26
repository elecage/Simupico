# ch41_bpm_basic.py — 정해 둔 문턱을 넘을 때마다 박동으로 센다 (기본 예제)
from machine import ADC
import micropython
import time
from sampler import Sampler
from ecg import Cleaner

micropython.alloc_emergency_exception_buf(100)
FS, N = 250, 50
THRESHOLD = 400                                 # 거른 신호가 이 값을 넘어가면 R파로 본다
ecg = ADC(26)


def read1(buf, k):
    buf[k] = ecg.read_u16() >> 4


clean = Cleaner(FS)
s = Sampler(read1, channels=1, n=N, rate=FS, hard=True)
s.start()
n = 0
prev = 0.0
last = None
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
        y = clean(v)
        if prev < THRESHOLD <= y:               # 아래에서 위로 문턱을 넘은 순간
            if last is not None and n - last > FS // 4:     # 0.25초 안의 두 번째는 무시
                print("심박 {:.0f} bpm".format(60 * FS / (n - last)))
            last = n
        prev = y
        n += 1
