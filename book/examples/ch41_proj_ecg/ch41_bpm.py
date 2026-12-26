# ch41_bpm.py — R파 검출기(팬-톰킨스 방식)와 R-R 간격의 중앙값으로 심박수를 낸다
from machine import ADC
import micropython
import time
from sampler import Sampler
from ecg import QRSDetector, HeartRate

micropython.alloc_emergency_exception_buf(100)
FS, N = 250, 50
ecg = ADC(26)


def read1(buf, k):
    buf[k] = ecg.read_u16() >> 4


qrs = QRSDetector(FS)                           # 원신호를 그대로 넣는다 (안에서 5~15Hz로 거른다)
hr = HeartRate(FS)
s = Sampler(read1, channels=1, n=N, rate=FS, hard=True)
s.start()
print("처음 2초는 문턱을 배운다")
while True:
    buf = s.get()
    if buf is None:
        time.sleep_ms(2)
        continue
    for v in buf:
        if qrs(v):
            rr = hr.beat(qrs.last_r)
            bpm = hr.bpm()
            if rr is None:
                print("R파")                    # 첫 R파이거나, 간격이 범위를 벗어남
            elif bpm is None:
                print("R-R {:.3f}초".format(rr))
            else:
                print("R-R {:.3f}초, 심박 {:.0f} bpm".format(rr, bpm))
