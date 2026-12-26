# line/law.py — 컨베이어 벨트 속도 제어 (48.2절). 하드 인터럽트에서 부르므로 정수만 쓰고 할당하지 않는다
"""43장의 law.py와 같은 방식: 모든 상태를 공유 배열 S(array("i"))의 칸에 둔다. PC에서도 그대로 실행된다.

단위
  위치(POS): 엔코더 카운트 (belt.rebase()가 2^27을 넘으면 0으로 돌린다)
  속도(VSP, VREF, VEL): 카운트/주기 × 256
  출력(OUT): 0.01%  (0~10000, 컨베이어는 한쪽으로만 돈다)
"""
try:
    from micropython import const
except ImportError:                     # PC
    def const(x):
        return x

VSP = const(0)          # 목표 속도
VREF = const(1)         # 기준 속도: 가속도 안에서 목표를 따라간다
VEL = const(2)          # 측정 속도 (거른 값)
POS = const(3)          # 엔코더 위치
INTEG = const(4)        # 적분 (0.01% × 256)
OUT = const(5)          # 출력
STATE = const(6)        # RUN, FAULTED
FAULT = const(7)
KP = const(8)           # 0.01% / (카운트/주기)
KI = const(9)
KFF = const(10)         # 앞먹임: 목표 속도에 필요한 출력의 어림
ACC = const(11)         # 주기마다 바뀌는 기준 속도
ST_N = const(12)        # 걸림 조건이 이어진 주기 수
HB = const(13)          # 감시 카운터
HEAD = const(14)        # 기록 개수
DUE = const(15)
LATE = const(16)
N = const(17)

RUN = const(0)
FAULTED = const(1)
F_NONE = const(0)
F_STALL = const(1)      # 걸림: 출력이 큰데 벨트가 돌지 않는다 (부품 끼임)
F_HOST = const(2)       # 메인 프로그램이 멈췄다
F_TIMER = const(3)

U_MAX = const(10000)
I_MAX = const(768000)   # 적분 한계 30% (3000 × 256)
E_CLAMP = const(5120)   # 곱하기 전에 오차를 자르는 범위 (20카운트/주기 × 256)
STALL_U = const(7000)
STALL_TICKS = const(50)


def fault(S, code):
    if S[STATE] != FAULTED:
        S[STATE] = FAULTED
        S[FAULT] = code
    S[OUT] = 0
    S[INTEG] = 0
    S[VREF] = 0


def step(S, pos):
    """주기마다 한 번: 엔코더 위치 pos로 출력(0.01%)을 계산한다."""
    dc = pos - S[POS]
    S[POS] = pos
    vf = S[VEL]
    vf += (dc * 256 - vf) >> 2                  # 1/4씩 따라가는 거르기
    S[VEL] = vf
    if S[STATE] == FAULTED:
        return 0
    S[HB] -= 1
    if S[HB] <= 0:
        fault(S, F_HOST)
        return 0
    # 기준 속도를 가속도 안에서 목표로
    r = S[VREF]
    sp = S[VSP]
    a = S[ACC]
    if r < sp:
        r = r + a if r + a < sp else sp
    elif r > sp:
        r = r - a if r - a > sp else sp
    S[VREF] = r
    if r == 0 and sp == 0:
        S[INTEG] = 0
        S[OUT] = 0
        S[ST_N] = 0
        return 0
    e = r - vf
    if e > E_CLAMP:
        e = E_CLAMP
    elif e < -E_CLAMP:
        e = -E_CLAMP
    i = S[INTEG] + S[KI] * e // 256
    if i > I_MAX:
        i = I_MAX
    elif i < -I_MAX:
        i = -I_MAX
    S[INTEG] = i
    u = (S[KFF] * r + S[KP] * e) // 256 + i // 256
    if u > U_MAX:
        u = U_MAX
    elif u < 0:
        u = 0
    # 걸림: 출력이 큰데 움직이지 않는다 → 멈춘다 (부품이 끼어도 모터와 벨트를 지킨다)
    if u >= STALL_U and dc == 0:
        S[ST_N] += 1
        if S[ST_N] >= STALL_TICKS:
            fault(S, F_STALL)
            return 0
    else:
        S[ST_N] = 0
    S[OUT] = u
    return u
