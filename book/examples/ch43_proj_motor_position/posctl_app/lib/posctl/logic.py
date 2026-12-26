# logic.py — 단위 바꾸기, 요청 검사, 상태 보고 (43.3~43.5절). PC에서도 시험한다
"""사람이 쓰는 단위(각도, rpm, %)와 law.py의 정수 단위를 서로 바꾼다.
실수 계산은 모두 여기(메인 프로그램 쪽)에서 하고, 인터럽트에는 정수만 넘긴다.
"""
from posctl import law

CPR = 1400                  # 출력축 1회전당 카운트 (2체배, 18.7절에서 잰 값)
TICK_MS = 10                # 제어 주기
TICK_S = TICK_MS / 1000
RPM_PER_V = (1000 / TICK_MS) * 60 / (256 * CPR)     # law의 속도 1단위가 몇 rpm인가
LIMIT_DEG = 3600            # 소프트 리밋: 원점에서 ±10회전
HB_TICKS = 100              # 메인 프로그램이 1초(100주기) 넘게 감시 카운터를 채우지 않으면 고장

DEFAULTS = {
    "kp": 2.5,              # %/카운트      위치 오차 1카운트(약 0.26°)당 출력
    "ki": 2.0,              # %/(카운트·초) 오차가 남아 있는 동안 쌓이는 출력
    "kd": 1.3,              # %/rpm        기준 속도와 측정 속도의 차이에 대한 출력
    "kff": 0.35,            # %/rpm        기준 속도로 미리 내는 출력 (피드포워드)
    "max_rpm": 150.0,       # 최고 속도
    "accel": 400.0,         # 가속도 (rpm/초)
    "tol_deg": 1.0,         # 도착 범위
    "fe_deg": 15.0,         # 추종 오차 한계
}
RANGES = {
    "kp": (0.0, 10.0), "ki": (0.0, 20.0), "kd": (0.0, 2.0), "kff": (0.0, 2.0),
    "max_rpm": (10.0, 240.0), "accel": (50.0, 5000.0),
    "tol_deg": (0.3, 10.0), "fe_deg": (5.0, 90.0),
}
STATE_NAMES = ("정지", "이동", "고장")
FAULT_NAMES = ("", "추종 오차", "걸림", "비상 정지", "감시 끊김", "제어 주기 멈춤")


def deg_to_q8(deg):
    return round(deg * CPR / 360 * 256)


def q8_to_deg(q):
    return q / 256 * 360 / CPR


def count_to_deg(c):
    return c * 360 / CPR


def gains_to_int(cfg):
    """설정(사람의 단위) → law의 정수 칸 값 {칸 번호: 값}."""
    v = 1 / RPM_PER_V                                   # 1rpm이 law의 속도 몇 단위인가
    return {
        law.KP: round(cfg["kp"] * 100),                 # 0.01%/카운트
        law.KI: round(cfg["ki"] * 100 * TICK_S * 256),  # 주기마다 적분에 더하는 양
        law.KD: round(cfg["kd"] * 100 * 256 / v),
        law.KFF: round(cfg["kff"] * 100 * 256 / v),
        law.VMAX: round(cfg["max_rpm"] * v),
        law.ACC: max(1, round(cfg["accel"] * TICK_S * v)),
        law.TOL: deg_to_q8(cfg["tol_deg"]),
        law.FE_MAX: deg_to_q8(cfg["fe_deg"]),
    }


def _number(x, name):
    if type(x) not in (int, float) or x != x or x in (float("inf"), float("-inf")):
        raise ValueError(name + ": 숫자가 아님")
    return float(x)


def check_move(body):
    """{"deg": 90} → 90.0. 숫자가 아니거나 범위를 벗어나면 ValueError."""
    if not isinstance(body, dict) or "deg" not in body:
        raise ValueError("deg가 없음")
    deg = _number(body["deg"], "deg")
    if not -LIMIT_DEG <= deg <= LIMIT_DEG:
        raise ValueError("범위 밖: ±{}°".format(LIMIT_DEG))
    return deg


def check_settings(body):
    """바꿀 설정만 검사해 돌려준다. 하나라도 틀리면 아무것도 바꾸지 않는다."""
    if not isinstance(body, dict) or not body:
        raise ValueError("바꿀 값이 없음")
    out = {}
    for k, x in body.items():
        if k not in RANGES:
            raise ValueError("모르는 설정: " + k)
        x = _number(x, k)
        lo, hi = RANGES[k]
        if not lo <= x <= hi:
            raise ValueError("{}: {}~{}".format(k, lo, hi))
        out[k] = x
    return out


def report(S, rpm_now=None):
    """공유 배열 → 웹 화면에 보낼 dict."""
    st = S[law.STATE]
    return {
        "state": STATE_NAMES[st],
        "fault": FAULT_NAMES[S[law.FAULT]] if st == law.FAULTED else "",
        "pos": round(count_to_deg(S[law.POS]), 1),
        "ref": round(q8_to_deg(S[law.REF]), 1),
        "tgt": round(q8_to_deg(S[law.TGT]), 1),
        "rpm": round(S[law.VEL] * RPM_PER_V, 1),
        "out": round(S[law.OUT] / 100, 1),
        "late_us": S[law.LATE],
        "busy_us": S[law.BUSY],
    }
