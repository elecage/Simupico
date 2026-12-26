# ch29_learn_centroid.py — 규칙 대신 예시를 모아 판단 기준을 만든다 (가장 가까운 중심)
from machine import ADC
import json
import time

LABELS = ("쾌적", "더움", "눅눅함")
SAMPLES = 5                                  # 상태마다 모을 예시 수

temp_pot = ADC(26)
humi_pot = ADC(27)


def read():
    return temp_pot.read_u16() / 65535, humi_pot.read_u16() / 65535    # 0~1로 맞춘다


# 1단계: 학습 — 상태마다 예시를 모아 평균(중심)을 구한다
centers = {}
for label in LABELS:
    xs = []
    for i in range(SAMPLES):
        input("'{}' 상태로 손잡이를 맞추고 Enter ({}/{}) ".format(label, i + 1, SAMPLES))
        xs.append(read())
    centers[label] = (sum(x[0] for x in xs) / SAMPLES, sum(x[1] for x in xs) / SAMPLES)
    print("  중심: ({:.2f}, {:.2f})".format(*centers[label]))

with open("/model.json", "w") as f:         # 배운 것(파라미터)을 파일로 남긴다
    json.dump(centers, f)
print("모델 저장: /model.json, 숫자 {}개".format(2 * len(centers)))


# 2단계: 추론 — 지금 값과 가장 가까운 중심의 이름을 고른다
def predict(x):
    best, best_d = None, 9.0
    for label, c in centers.items():
        d = (x[0] - c[0]) ** 2 + (x[1] - c[1]) ** 2
        if d < best_d:
            best, best_d = label, d
    return best, best_d


while True:
    x = read()
    label, d = predict(x)
    print("({:.2f}, {:.2f}) → {} (거리² {:.3f})".format(x[0], x[1], label, d))
    time.sleep(0.5)
