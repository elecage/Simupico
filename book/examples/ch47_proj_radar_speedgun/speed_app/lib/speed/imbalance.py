# speed/imbalance.py — I/Q 채널의 이득과 위상 차이를 잰다 (47.3절)
"""모듈 앞에서 손을 천천히(1m/s 안팎) 움직이며 기록한 I/Q로 잰다. 느린 움직임은 도플러 주파수가
낮아(약 160Hz) Q의 샘플 시각 차이(15.6µs)가 위상으로 1°도 되지 않으므로, 모듈 자체의 차이만 남는다.
위상이 고르게 돌아가는 신호라면 E[I²] : E[Q²] = 1 : g², E[I·Q] = g·sin(φ)·E[I²] 이다.
"""
import math


def estimate(buf, k, n):
    """k번째 쌍부터 n쌍. (Q의 상대 이득 g, 위상 오차 φ [rad]). 한 채널이라도 신호가 없으면 None"""
    mi = mq = 0
    for i in range(n):
        mi += buf[2 * (k + i)]
        mq += buf[2 * (k + i) + 1]
    mi /= n
    mq /= n
    a = b = c = 0.0
    for i in range(n):
        x = buf[2 * (k + i)] - mi
        q = buf[2 * (k + i) + 1] - mq
        a += x * x
        b += q * q
        c += x * q
    if a < n or b < n:                  # 표준편차 1칸 미만: 신호 없음
        return None
    g = math.sqrt(b / a)
    return g, math.asin(max(-1.0, min(1.0, c / math.sqrt(a * b))))
