# scope/trigger.py — 화면을 어디서 시작할지 정하는 소프트웨어 트리거 (45.3절)
"""신호를 두 화면 길이만큼 모은 뒤, 앞쪽에서 트리거 조건을 처음 만족하는 곳을 찾는다.
찾은 곳이 화면의 pre(1/4) 지점에 오도록 화면을 자른다. 하드웨어를 쓰지 않으므로 PC에서 시험한다.
"""


def simple(x, level, edge, start, end):
    """기본 예제: 앞 샘플은 level 미만, 지금 샘플은 level 이상인 첫 곳 (rise). 없으면 -1."""
    for i in range(max(start, 1), end):
        a, b = x[i - 1], x[i]
        if (a < level <= b) if edge == "rise" else (a >= level > b):
            return i
    return -1


def hyst(x, level, h, edge, start, end):
    """개선 예제: rise면 level - h 아래로 내려간 적이 있어야(장전) level을 넘을 때 트리거.
    잡음이 level 근처에서 오르내려도 한 번 넘은 뒤에는 h만큼 되돌아가기 전까지 무시한다."""
    if h <= 0:
        return simple(x, level, edge, start, end)
    armed = False
    if edge == "rise":
        low = level - h
        for i in range(start, end):
            v = x[i]
            if v < low:
                armed = True
            elif armed and v >= level:
                return i
    else:
        high = level + h
        for i in range(start, end):
            v = x[i]
            if v > high:
                armed = True
            elif armed and v <= level:
                return i
    return -1


def window(x, n, level, h, edge, pre):
    """2n개를 모은 x에서 n개짜리 화면의 시작 위치와 트리거를 찾았는지.
    트리거는 [pre*n, pre*n + n) 안에서 찾고, 못 찾으면 맨 앞부터 보여 준다(자동 모드)."""
    p = int(pre * n)
    if edge == "none":
        return 0, False
    i = hyst(x, level, h, edge, p, p + n)
    if i < 0:
        return 0, False
    return i - p, True
