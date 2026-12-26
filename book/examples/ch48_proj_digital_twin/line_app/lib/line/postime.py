# line/postime.py — 시각을 벨트 위치로 바꾼다 (48.4절). 하드웨어를 쓰지 않으므로 PC에서 시험한다
"""센서 인터럽트는 시각(ticks_us)만 남긴다. 벨트는 10ms마다 (시각, 엔코더 위치)를 기록한다.
센서 시각을 사이에 둔 두 기록을 찾아 직선으로 이으면 그 순간의 벨트 위치를 안다.
10ms 동안 벨트 속도는 거의 바뀌지 않으므로 오차는 1카운트(0.05mm) 안팎이다.
"""


def interp(T, P, head, n, t, diff):
    """T, P: 길이 n의 원형 기록 (시각, 위치). head: 지금까지 쓴 개수. diff(a, b) = b - a.
    t가 가장 새 기록보다 늦으면 마지막 두 기록으로 내다본다 (최대 2주기). 너무 오래됐으면 None."""
    if head < 2:
        return None
    last = (head - 1) % n
    prev = (head - 2) % n
    dt_last = diff(T[last], t)
    if dt_last >= 0:                                # 가장 새 기록보다 뒤: 마지막 속도로 내다본다
        span = diff(T[prev], T[last])
        if span <= 0 or dt_last > 2 * span:
            return None
        return P[last] + (P[last] - P[prev]) * dt_last // span
    k = head - 1
    oldest = head - n if head > n else 0
    while k - 1 >= oldest:
        a = (k - 1) % n
        b = k % n
        if diff(T[a], t) >= 0:                      # T[a] <= t < T[b]
            span = diff(T[a], T[b])
            if span <= 0:
                return P[a]
            return P[a] + (P[b] - P[a]) * diff(T[a], t) // span
        k -= 1
    return None
