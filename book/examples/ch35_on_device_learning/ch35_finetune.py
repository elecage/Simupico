# ch35_finetune.py — 새 사용자의 기록으로 신경망의 마지막 층만 피코에서 다시 학습한다
import json
import time
import tinynn
import finetune
from capture import load_examples
from safefile import save_json

EPOCHS, LR = 30, 0.05

with open("/mlp_int8.json") as f:
    m = json.load(f)                        # 저장할 때 다시 쓰려고 파일 내용을 그대로 둔다
model = tinynn.Model(m)


def accuracy(path):
    labels, rows = load_examples(path)
    return sum(model.best(x)[0] == y for y, x in zip(labels, rows)) / len(labels)


print("미세 조정 전: 정확도 {:.3f}".format(accuracy("/user_test.csv")))
labels, rows = load_examples("/user_train.csv")
H = [finetune.hidden(model, x) for x in rows]           # 앞쪽 층은 그대로 두고 마지막 층의 입력만 구한다
Y = [model.labels.index(y) for y in labels]
head = finetune.Head(model.layers[-1])
t0 = time.ticks_ms()
hist = head.train(H, Y, epochs=EPOCHS, lr=LR)
dt = time.ticks_diff(time.ticks_ms(), t0)
for e in range(0, EPOCHS, 5):
    print("에포크 {:2d}: 손실 {:.3f}".format(e + 1, hist[e]))
print("예시 {}개, {}에포크: {}ms".format(len(H), EPOCHS, dt))
model.layers[-1] = tinynn.Dense(head.layer())          # 학습한 마지막 층으로 바꾼다
print("미세 조정 후: 정확도 {:.3f}".format(accuracy("/user_test.csv")))
m["layers"][-1] = head.layer()
save_json("/mlp_user.json", m)              # 임시 파일에 쓰고 이름을 바꾼다 (23.4절)
print("저장: /mlp_user.json")
