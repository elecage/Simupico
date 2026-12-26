# ch34_check.py — 피코의 이상 점수가 PC(scikit-learn)의 점수와 같은지 vib_check.csv로 확인한다
import time
import anomaly

model = anomaly.load("/vib_kmeans.json")
print("군집 {}개, 임계값 {:.2f}".format(len(model.centers), model.threshold))
n = worst = 0
t_sum = 0
with open("/vib_check.csv") as f:
    head = f.readline().strip().split(",")
    for line in f:
        v = [float(x) for x in line.split(",")]
        ref, feat = v[0], v[1:]             # 첫 열은 PC가 계산한 점수
        t0 = time.ticks_us()
        score, k = model.score(feat)
        t_sum += time.ticks_diff(time.ticks_us(), t0)
        worst = max(worst, abs(score - ref))
        n += 1
print("{}개 비교: 가장 큰 차이 {:.2e}, 점수 하나 {}µs".format(n, worst, t_sum // n))
