# ch33_xor.py — 은닉층에 뉴런 2개를 두면 XOR을 풀 수 있다
import math


def neuron(x, w, b):
    z = b
    for xi, wi in zip(x, w):
        z += xi * wi
    return 1 / (1 + math.exp(-z))


for x in ((0, 0), (0, 1), (1, 0), (1, 1)):
    h1 = neuron(x, (20, 20), -10)           # 은닉 뉴런 1: OR (하나라도 1이면 1)
    h2 = neuron(x, (-20, -20), 30)          # 은닉 뉴런 2: NAND (둘 다 1이 아니면 1)
    y = neuron((h1, h2), (20, 20), -30)     # 출력 뉴런: h1 AND h2
    print("{} → 은닉 ({:.2f}, {:.2f}) → 출력 {:.3f}".format(x, h1, h2, y))
