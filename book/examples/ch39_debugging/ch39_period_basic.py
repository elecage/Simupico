# ch39_period_basic.py — 10ms마다 일하는 반복문. 디버그 핀으로 실제 주기를 본다
import time
from probe import Probe
from signal_data import make_samples           # 38장
import stats                                   # 38장

PERIOD_MS = 10
loop_pin = Probe(2)                            # 로직 분석기 CH0: 반복 시작마다 펄스
work_pin = Probe(3)                            # CH1: 계산하는 동안 HIGH

buf = make_samples(n=256)
starts = []
for i in range(200):
    loop_pin.pulse()
    starts.append(time.ticks_us())
    with work_pin:
        mean, rms, p2p = stats.stats_int(buf)
    if i % 50 == 0:
        print("RMS {:.3f}V".format(rms))
    time.sleep_ms(PERIOD_MS)

d = [time.ticks_diff(b, a) for a, b in zip(starts, starts[1:])]
print("주기: 최소 {}µs, 평균 {}µs, 최대 {}µs".format(min(d), sum(d) // len(d), max(d)))
