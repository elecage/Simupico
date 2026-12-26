# ch31_verify.py — CSV 파일 하나의 특징을 피코에서 계산해 한 줄로 출력한다
# test_signal.csv(또는 30장에서 모은 CSV)를 보드의 루트(/)에 올려 둔다
from array import array
import features

PATH = "/test_signal.csv"

cols = [array("f") for _ in range(6)]
with open(PATH) as f:
    f.readline()                            # 첫 줄(ax,ay,...)은 건너뛴다
    for line in f:
        for c, v in enumerate(line.split(",")):
            cols[c].append(float(v))
feat = features.extract(cols)
print("[" + ", ".join("{:.6g}".format(v) for v in feat) + "]")    # 유효숫자 6자리
