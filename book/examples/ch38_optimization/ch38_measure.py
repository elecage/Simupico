# ch38_measure.py — µs 단위로 여러 번 재어 최소·중앙값·최대를 본다 (개선 예제)
from signal_data import make_samples
from perf import timeit
import stats

buf = make_samples()
for name, fn, args in (("stats_basic", stats.stats_basic, (buf,)),
                       ("stats_viper", stats.stats_viper, (buf, 2048))):
    t_min, t_med, t_max = timeit(fn, *args, n=20)
    print("{}: 최소 {}µs, 중앙값 {}µs, 최대 {}µs".format(name, t_min, t_med, t_max))
