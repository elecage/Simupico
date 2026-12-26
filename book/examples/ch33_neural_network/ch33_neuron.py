# ch33_neuron.py — 뉴런 하나로 AND는 되지만 XOR은 안 되는 것을 확인한다
import math

INPUTS = ((0, 0), (0, 1), (1, 0), (1, 1))
AND = (0, 0, 0, 1)
XOR = (0, 1, 1, 0)


def neuron(x, w, b):
    z = b
    for xi, wi in zip(x, w):
        z += xi * wi                        # 가중합: 입력 × 가중치를 모두 더하고 편향을 더한다
    return 1 / (1 + math.exp(-z))           # 활성화 함수: 시그모이드 (0~1)


W, B = (6.0, 6.0), -9.0                     # 두 입력이 모두 1일 때만 가중합이 양수
print("AND:", ["{:.3f}".format(neuron(x, W, B)) for x in INPUTS])


def search(target):
    """가중치 w1, w2와 편향 b를 -10~10에서 2씩 바꿔 가며 가장 많이 맞히는 조합을 찾는다."""
    best = (0, None)
    for w1 in range(-10, 11, 2):
        for w2 in range(-10, 11, 2):
            for b in range(-10, 11, 2):
                ok = sum((neuron(x, (w1, w2), b) > 0.5) == t for x, t in zip(INPUTS, target))
                if ok > best[0]:
                    best = (ok, (w1, w2, b))
    return best


for name, target in (("AND", AND), ("XOR", XOR)):
    ok, wb = search(target)
    print("{}: 가장 많이 맞힌 수 {}/4, w1, w2, b = {}".format(name, ok, wb))
