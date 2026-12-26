# node/logic.py — 하드웨어와 관계없는 판단 (PC에서 시험한다)
"""배터리 상태에 따른 동작, 측정값 포장, 보내기 실패 뒤의 기다림, 배터리 수명 계산."""

NORMAL, LOW, CRITICAL = 0, 1, 2
NAMES = ("정상", "부족", "위험")


def battery_state(v, prev, low=3.6, critical=3.4, band=0.1):
    """배터리 전압 → 상태. 한 번 내려간 상태는 band만큼 올라와야 돌아간다 (히스테리시스)."""
    if v < critical or (prev == CRITICAL and v < critical + band):
        return CRITICAL
    if v < low or (prev >= LOW and v < low + band):
        return LOW
    return NORMAL


MAX_SLEEP_S = 4200                              # rp2의 deepsleep은 약 71분(2³²µs)을 넘길 수 없다


def plan(state, cfg):
    """상태 → (잠자는 시간 s, 몇 번 재고 한 번 보낼지). 위험이면 보내지 않는다(0)."""
    if state == CRITICAL:
        return min(MAX_SLEEP_S, cfg["measure_s"] * 6), 0
    if state == LOW:
        return min(MAX_SLEEP_S, cfg["measure_s"] * 2), cfg["send_every"]
    return min(MAX_SLEEP_S, cfg["measure_s"]), cfg["send_every"]


def pack(t, rh):
    """온도(°C)와 습도(%)를 32비트 정수 하나로: 위 16비트 = 온도 × 100 (부호 있음), 아래 16비트 = 습도 × 100."""
    ti = int(round(t * 100)) & 0xFFFF
    hi = max(0, min(10000, int(round(rh * 100))))
    return (ti << 16) | hi


def unpack(v):
    ti = (v >> 16) & 0xFFFF
    if ti & 0x8000:
        ti -= 0x10000
    return ti / 100, (v & 0xFFFF) / 100


def backoff(fails, limit=4):
    """보내기를 연속 fails번 실패했을 때 건너뛸 보내기 기회의 수: 0, 1, 2, 4, 4, ..."""
    if fails <= 0:
        return 0
    return min(limit, 1 << (fails - 1))


def average_ma(p, period_s, send_every):
    """평균 전류(mA). p: 측정값 dict
    sleep_ma: 잠든 전류, wake_ma·wake_s: 깨어나 재고 다시 잠들기까지, send_ma·send_s: 무선을 켜고 보내는 동안.
    send_every번 깨어날 때마다 한 번 보낸다 (0이면 보내지 않음)."""
    n = max(1, send_every)
    t_cycle = period_s * n                                  # 한 번 보내는 동안의 시간
    t_wake = n * p["wake_s"] + (p["send_s"] if send_every else 0)
    q = n * p["wake_ma"] * p["wake_s"] + p["sleep_ma"] * (t_cycle - t_wake)
    if send_every:
        q += p["send_ma"] * p["send_s"]
    return q / t_cycle + p.get("always_ma", 0)


def life_days(capacity_mah, avg_ma, usable=0.8):
    return capacity_mah * usable / avg_ma / 24
