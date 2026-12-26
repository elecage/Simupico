# law.py — 위치 제어 계산 (43.3절). 하드 인터럽트에서 부르므로 정수만 쓰고 메모리를 할당하지 않는다
"""모든 상태는 공유 배열 S(array("i"))의 칸에 둔다. PC에서도 그대로 실행된다 (pc/sim.py, tests/).

단위
  위치(TGT, REF): 카운트 × 256      정수로 1카운트보다 작은 움직임까지 나타낸다
  속도(VREF, VEL): 카운트/주기 × 256
  출력(OUT): 0.01%                   ±10000 = ±100%
  게인: logic.gains_to_int()가 사람이 쓰는 단위(%/카운트 등)에서 바꾼 정수

rp2의 작은 정수는 ±2^30(약 10억)까지이다. 이를 넘는 정수는 메모리를 할당하므로,
곱하기 전에 오차를 E_CLAMP로 자르고, 위치는 소프트 리밋(±10회전) 안에 둔다.
"""
try:
    from micropython import const
except ImportError:                     # PC
    def const(x):
        return x

# S의 칸 번호 ------------------------------------------------------------------
TGT = const(0)          # 목표 위치
REF = const(1)          # 기준 위치: 프로파일이 목표를 향해 주기마다 옮겨 가는 값
VREF = const(2)         # 기준 속도
POS = const(3)          # 엔코더 위치 (카운트)
VEL = const(4)          # 측정 속도 (거른 값)
INTEG = const(5)        # 적분 (0.01% × 65536)
OUT = const(6)          # 출력
STATE = const(7)        # IDLE, MOVING, FAULTED
FAULT = const(8)        # 고장 코드 (처음 생긴 것)
KP = const(9)
KI = const(10)
KD = const(11)
KFF = const(12)
VMAX = const(13)        # 최고 속도
ACC = const(14)         # 가속도: 주기마다 바뀌는 속도
TOL = const(15)         # 도착 범위
FE_MAX = const(16)      # 추종 오차 한계
FE_N = const(17)        # 추종 오차가 한계를 넘은 연속 주기 수
ST_N = const(18)        # 걸림 조건이 이어진 주기 수
HB = const(19)          # 감시 카운터: 메인 프로그램이 채우고 주기마다 1씩 준다
TICKS = const(20)       # 주기 수
DUE = const(21)         # 이번 주기가 시작해야 했던 시각 (µs)
LATE = const(22)        # 가장 늦게 시작한 주기의 지연 (µs)
BUSY = const(23)        # 한 주기의 가장 긴 처리 시간 (µs)
HEAD = const(24)        # 기록 버퍼에 쓴 개수
N = const(25)

IDLE = const(0)
MOVING = const(1)
FAULTED = const(2)

F_NONE = const(0)
F_FOLLOW = const(1)     # 추종 오차: 엔코더 선 빠짐, 방향 반대, 큰 부하
F_STALL = const(2)      # 걸림: 출력이 큰데 움직이지 않음
F_ESTOP = const(3)      # 비상 정지 버튼
F_HOST = const(4)       # 메인 프로그램이 감시 카운터를 채우지 않음
F_TIMER = const(5)      # 제어 주기가 멈춤 (메인 프로그램이 판단)

U_MAX = const(10000)    # 출력 한계 100%
I_MAX = const(196608000)    # 적분 한계 30% (3000 × 65536)
E_CLAMP = const(524288) # 곱하기 전에 오차를 자르는 범위 (2048카운트 × 256)
E_I = const(65536)      # 적분에 넣는 오차의 범위 (256카운트 × 256)
FE_TICKS = const(5)     # 추종 오차가 0.05초(5주기) 이어지면 고장
STALL_U = const(6000)   # 출력 60% 이상으로
STALL_TICKS = const(50) # 0.5초 동안 한 카운트도 움직이지 않으면 걸림
V_STOP = const(256)     # 도착으로 볼 속도: 1카운트/주기 이하


def fault(S, code):
    if S[STATE] != FAULTED:
        S[STATE] = FAULTED
        S[FAULT] = code
    S[OUT] = 0
    S[INTEG] = 0


def profile(S):
    """사다리꼴 속도 프로파일: 기준 위치를 최고 속도와 가속도 안에서 목표로 옮긴다."""
    tgt = S[TGT]
    ref = S[REF]
    v = S[VREF]
    d = tgt - ref
    if d == 0 and v == 0:
        return
    a = S[ACC]
    if d >= 0:
        sd, dist = 1, d
    else:
        sd, dist = -1, -d
    if v * sd < 0:                              # 반대쪽으로 가는 중: 먼저 줄여 멈춘다
        v += sd * a
        if v * sd > 0:
            v = 0
    else:
        sp = v * sd                             # 목표 쪽으로의 빠르기 (0 이상)
        up = sp + a
        if up > S[VMAX]:
            up = S[VMAX]
        if up + up * up // (2 * a) <= dist:     # 더 빨라져도 목표 앞에서 멈출 수 있다
            sp = up
        elif sp + sp * sp // (2 * a) > dist:    # 지금 빠르기로는 지나친다: 줄인다
            sp -= a
        if sp <= 0:                             # 남은 거리가 아주 짧다: 한 걸음에 끝낸다
            sp = dist if dist < a else a
            if sp > S[VMAX]:
                sp = S[VMAX]
        v = sp * sd
    ref += v
    if (ref - tgt) * sd >= 0 and abs(v) <= a:   # 거의 멈춘 채 닿았다: 목표에 맞춘다
        ref = tgt
        v = 0
    # 빠른 채로 지나쳤으면(가까운 새 목표) 그대로 둔다. 다음 주기에 줄여 멈춘 뒤 돌아온다
    S[REF] = ref
    S[VREF] = v


def control(S, pos):
    """엔코더 위치 pos로 출력(0.01%)을 계산한다. 추종 오차와 걸림을 함께 본다."""
    vm = (pos - S[POS]) * 256                   # 이번 주기에 움직인 양
    S[POS] = pos
    vf = S[VEL]
    vf += (vm - vf) >> 1                        # 절반씩 따라가는 거르기 (카운트 단위의 계단을 줄인다)
    S[VEL] = vf
    e = S[REF] - pos * 256
    if e > E_CLAMP:
        e = E_CLAMP
    elif e < -E_CLAMP:
        e = -E_CLAMP
    if S[STATE] == FAULTED:
        return 0
    # 추종 오차: 기준 위치를 따라가지 못하는 시간이 길면 고장
    if abs(e) > S[FE_MAX]:
        S[FE_N] += 1
        if S[FE_N] >= FE_TICKS:
            fault(S, F_FOLLOW)
            return 0
    else:
        S[FE_N] = 0
    # 걸림: 지난 출력이 큰데 움직이지 않는 시간이 길면 고장
    if abs(S[OUT]) >= STALL_U and vm == 0:
        S[ST_N] += 1
        if S[ST_N] >= STALL_TICKS:
            fault(S, F_STALL)
            return 0
    else:
        S[ST_N] = 0
    done = S[REF] == S[TGT] and S[VREF] == 0
    if done and abs(e) <= S[TOL] and abs(vf) <= V_STOP:     # 도착: 출력을 끄고(브레이크) 적분은 그대로 둔다
        S[STATE] = IDLE
        S[OUT] = 0
        return 0
    S[STATE] = MOVING
    vref = S[VREF]
    ei = e
    if ei > E_I:
        ei = E_I
    elif ei < -E_I:
        ei = -E_I
    i = S[INTEG] + S[KI] * ei
    if i > I_MAX:
        i = I_MAX
    elif i < -I_MAX:
        i = -I_MAX
    u = (S[KP] * e >> 8) + (i >> 16) + (S[KD] * (vref - vf) >> 8) + (S[KFF] * vref >> 8)
    if u > U_MAX:
        u = U_MAX
    elif u < -U_MAX:
        u = -U_MAX
    else:
        S[INTEG] = i                            # 출력이 한계에 걸리지 않았을 때만 적분한다 (18.10절)
    S[OUT] = u
    return u


def step(S, pos, estop):
    """한 주기: 감시 → 프로파일 → 제어. 출력(0.01%)을 돌려준다."""
    S[TICKS] = (S[TICKS] + 1) & 0x1FFFFFFF      # 2^30을 넘지 않게 (작은 정수)
    if estop:
        fault(S, F_ESTOP)
    hb = S[HB] - 1
    if hb <= 0:
        hb = 0
        fault(S, F_HOST)
    S[HB] = hb
    if S[STATE] != FAULTED:
        profile(S)
    return control(S, pos)
