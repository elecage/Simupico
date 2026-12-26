# ch38_measure_basic.py — 실행 시간을 ms 단위로 한 번씩 잰다 (기본 예제)
import time
from signal_data import make_samples
import stats

buf = make_samples()
for name, fn, args in (("stats_basic", stats.stats_basic, (buf,)),
                       ("stats_viper", stats.stats_viper, (buf, 2048))):
    for _ in range(3):
        t0 = time.ticks_ms()
        fn(*args)
        print(name, time.ticks_diff(time.ticks_ms(), t0), "ms")
