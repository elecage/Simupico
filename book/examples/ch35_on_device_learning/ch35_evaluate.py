# ch35_evaluate.py — 33장의 신경망을 새 사용자의 기록(/user_test.csv)으로 시험한다
import tinynn
from capture import load_examples

model = tinynn.load("/mlp_int8.json")       # 다른 사람들의 데이터로 Colab에서 학습한 모델
labels, rows = load_examples("/user_test.csv")
hit = {k: [0, 0] for k in model.labels}     # 라벨마다 [맞힌 수, 전체 수]
for label, feat in zip(labels, rows):
    guess, p = model.best(feat)
    hit[label][1] += 1
    if guess == label:
        hit[label][0] += 1
    else:
        print("틀림: {} → {} ({:.0f}%)".format(label, guess, p * 100))
for k, (ok, n) in hit.items():
    print("{:10s} {}/{}".format(k, ok, n))
print("정확도 {:.3f}".format(sum(v[0] for v in hit.values()) / len(labels)))
