# register.py — 동작마다 내 제스처를 등록하고, 바로 검사한다 (44.4절)
"""register(cap, show, labels, repeat, path) → 저장한 KNN 또는 None(취소)

1. 라벨마다 repeat번 버튼을 누르고 2초 동안 제스처를 한다 (35장의 Capture)
2. 한 개 빼기 검사(quality.check)로 라벨마다 맞힌 비율을 본다
3. 80%에 못 미친 라벨이 있으면 알려 주고, 짧게 누르면 그 라벨만 다시 등록한다. 길게 누르면 그대로 저장한다
"""
import features
import knn
from arm import quality
from arm.actions import NAMES


def _build(examples):
    m = knn.KNN(len(features.NAMES), k=3, capacity=max(20, len(examples)))
    for x, lab in examples:
        m.add(x, lab)
    m.fit_scale()
    return m


def register(cap, show, labels, repeat=5, path="/knn.bin", need=0.8):
    examples = []
    todo = list(labels)
    while True:
        examples = [e for e in examples if e[1] not in todo]     # 다시 할 라벨의 옛 예시는 버린다
        for lab in todo:
            for r in range(repeat):
                x = cap.take("{} {}/{}".format(NAMES[lab], r + 1, repeat))
                if x is None:
                    return None                                 # 길게 누르면 취소
                examples.append((x, lab))
        model = _build(examples)
        score, pairs = quality.check(model)
        for lab in labels:
            ok, n = score[lab]
            print("{:8s} {}/{}".format(NAMES[lab], ok, n))
        for truth, guess, c in pairs:
            print("  {} → {} {}번".format(NAMES[truth], NAMES[guess], c))
        todo = quality.weak(score, need)
        if not todo:
            break
        show("헷갈림: " + ",".join(NAMES[t] for t in todo), "짧게 다시, 길게 저장")
        if cap.wait() == "long":
            break
    model.auto_threshold()
    model.save(path)
    show("등록 완료", "예시 {}개".format(len(model)))
    return model
