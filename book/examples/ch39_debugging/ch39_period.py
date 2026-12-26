# ch39_period.py — 다음 시작 시각을 정해 두고 기다린다: 계산·출력 시간과 관계없이 주기가 일정하다
import time
from probe import Probe
from signal_data import make_samples
import stats

PERIOD_US = 10_000
loop_pin = Probe(2)
work_pin = Probe(3)

buf = make_samples(n=256)
starts = []
next_t = time.ticks_us()
for i in range(200):
    wait = time.ticks_diff(next_t, time.ticks_us())
    if wait > 0:
        time.sleep_us(wait)                                 # 시작 시각까지 기다린다
    elif wait < -PERIOD_US:
        next_t = time.ticks_us()                            # 한 주기 넘게 늦었으면 따라잡지 않고 새로 센다
    loop_pin.pulse()
    starts.append(time.ticks_us())
    next_t = time.ticks_add(next_t, PERIOD_US)              # 다음 시작 시각은 "지금"이 아니라 "예정"에서 센다
    with work_pin:
        mean, rms, p2p = stats.stats_int(buf)
    if i % 50 == 0:
        print("RMS {:.3f}V".format(rms))

d = [time.ticks_diff(b, a) for a, b in zip(starts, starts[1:])]
print("주기: 최소 {}µs, 평균 {}µs, 최대 {}µs".format(min(d), sum(d) // len(d), max(d)))
