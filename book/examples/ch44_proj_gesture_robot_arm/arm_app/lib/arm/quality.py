# quality.py — 등록한 제스처를 바로 검사한다 (44.4절). 보드와 PC에서 같은 파일을 쓴다
"""check(model) : 예시마다 자기를 뺀 나머지 예시로 판단해 본다 (한 개 빼기 검사, leave-one-out).
  돌려주는 값: ({라벨: (맞힌 수, 전체)}, [(정답, 판단, 횟수), ...] 틀린 쌍을 많은 순으로)
weak(result, need) : 맞힌 비율이 need보다 낮은 라벨 목록
"""


def _vote(model, best):
    votes = {}
    for s, i in best:
        lab = model.labels[i]
        votes[lab] = votes.get(lab, 0) + 1
    top = max(votes.values())
    for s, i in best:                       # 동점이면 더 가까운 쪽 (knn.predict와 같다)
        if votes[model.labels[i]] == top:
            return model.labels[i]


def check(model):
    d = model.dim
    score = {}
    wrong = {}
    for i, truth in enumerate(model.labels):
        x = model.data[i * d:(i + 1) * d]
        guess = _vote(model, model.neighbors(x, skip=i))
        ok, n = score.get(truth, (0, 0))
        score[truth] = (ok + (guess == truth), n + 1)
        if guess != truth:
            wrong[(truth, guess)] = wrong.get((truth, guess), 0) + 1
    pairs = sorted(((t, g, c) for (t, g), c in wrong.items()), key=lambda r: -r[2])
    return score, pairs


def weak(score, need=0.8):
    return [lab for lab, (ok, n) in score.items() if ok < need * n]
