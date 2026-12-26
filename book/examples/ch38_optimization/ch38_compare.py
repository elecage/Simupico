# ch38_compare.py — 여러 구현의 결과, 실행 시간, 메모리 할당을 비교한다 (⑤, ⑥은 모듈이 있을 때만)
from signal_data import make_samples
from perf import timeit, allocated
import stats

buf = make_samples()                        # 12비트 값 1,024개 (array "H")
cases = (("①기본", stats.stats_basic, (buf,)),
         ("②정수", stats.stats_int, (buf,)),
         ("③native", stats.stats_native, (buf,)),
         ("④viper", stats.stats_viper, (buf, 2048)))
if stats.faststats:                         # 38.4절: faststats.mpy가 있으면 함께 비교
    cases += (("⑤C(.mpy)", stats.stats_c, (buf,)),)
if stats.cstats:                            # 38.4절: cstats가 들어간 펌웨어
    cases += (("⑥C(펌웨어)", stats.stats_cmod, (buf,)),)

print("평균(V), RMS(V), 최대-최소(V)")
for name, fn, args in cases:
    print("{:10s} {}".format(name, ", ".join("{:.4f}".format(v) for v in fn(*args))))

print("\n{:10s} {:>8s} {:>8s} {:>8s} {:>10s}".format("구현", "최소µs", "중앙µs", "최대µs", "할당B"))
for name, fn, args in cases:
    t_min, t_med, t_max = timeit(fn, *args, n=20)
    print("{:10s} {:8d} {:8d} {:8d} {:10d}".format(name, t_min, t_med, t_max, allocated(fn, *args)))
