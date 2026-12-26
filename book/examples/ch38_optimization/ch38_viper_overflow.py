# ch38_viper_overflow.py — 샘플 4,096개, 큰 진폭에서 바이퍼의 32비트 정수가 넘치는지 확인한다
from signal_data import make_samples
import stats

buf = make_samples(amplitude=1500, n=4096)
for name, fn, args in (("정수(파이썬)", stats.stats_int, (buf,)),
                       ("viper 32비트 누적", stats.stats_viper_bad, (buf, 2048)),
                       ("viper 블록 누적", stats.stats_viper, (buf, 2048))):
    mean, rms, p2p = fn(*args)
    print("{}: 평균 {:.4f}V, RMS {:.4f}V, 최대-최소 {:.4f}V".format(name, mean, rms, p2p))
