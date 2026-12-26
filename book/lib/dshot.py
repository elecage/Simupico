# dshot.py — 보드의 /lib 폴더에 저장
"""DShot ESC 신호 (50장). PIO로 펄스를 만들어 CPU는 값만 넣는다.

DShot      : 일반 DShot (보내기만). DShot150/300/600
DShotBidir : 양방향 DShot. 신호를 뒤집어 보내고, ESC가 돌려주는 회전 주기(eRPM)를 받는다
"""
from machine import Pin
import rp2
import time

CMD_BEEP1 = 1
CMD_SPIN_DIRECTION_NORMAL = 20
CMD_SPIN_DIRECTION_REVERSED = 21


def frame(value, telemetry=0, inverted=False):
    """11비트 값(0~2047)과 텔레메트리 비트로 16비트 프레임을 만든다."""
    v = ((value & 0x7FF) << 1) | (telemetry & 1)
    crc = (v ^ (v >> 4) ^ (v >> 8)) & 0x0F
    if inverted:
        crc = ~crc & 0x0F                       # 양방향 DShot은 체크섬을 뒤집는다
    return (v << 4) | crc


def throttle_value(t):
    """스로틀 0.0~1.0 → DShot 값 48~2047. 0은 정지(무장 상태 유지)."""
    if t <= 0:
        return 0
    return 48 + int(min(t, 1.0) * 1999)


# 일반 DShot: 비트 하나 = 8클록. 1은 6클록 HIGH, 0은 3클록 HIGH
@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW, out_shiftdir=rp2.PIO.SHIFT_LEFT,
             autopull=True, pull_thresh=16)
def _dshot_tx():
    wrap_target()
    label("bit")
    out(x, 1)                                   # 1 LOW
    set(pins, 1) [1]                            # 2 HIGH
    jmp(not_x, "zero")                          # 1 HIGH  (여기까지 HIGH 3)
    set(pins, 1) [2]                            # 3 HIGH  (1 비트는 HIGH 6)
    set(pins, 0)                                # 1 LOW   → out까지 LOW 2, 합계 8
    wrap()
    label("zero")
    set(pins, 0) [2]                            # 3 LOW
    jmp("bit")                                  # 1 LOW   → out까지 LOW 5, 합계 8


class DShot:
    def __init__(self, pin, speed=300, sm_id=0):
        self.pin = Pin(pin, Pin.OUT, value=0)
        self.sm = rp2.StateMachine(sm_id, _dshot_tx, freq=speed * 1000 * 8, set_base=self.pin)
        self.sm.active(1)

    def send(self, value, telemetry=0):
        self.sm.put(frame(value, telemetry) << 16)   # 위 16비트부터 내보낸다

    def throttle(self, t):
        self.send(throttle_value(t))

    def command(self, cmd, repeat=1, gap_ms=1):
        for _ in range(repeat):
            self.send(cmd, telemetry=1)          # 명령은 텔레메트리 비트를 켠다
            time.sleep_ms(gap_ms)

    def arm(self, ms=500):
        """ESC가 무장하도록 0을 계속 보낸다."""
        t_end = time.ticks_add(time.ticks_ms(), ms)
        while time.ticks_diff(t_end, time.ticks_ms()) > 0:
            self.send(0)
            time.sleep_ms(1)

    def deinit(self):
        self.sm.active(0)


# 양방향 DShot: 보내는 비트 = 40클록 (HIGH/LOW를 뒤집어 보냄), 받는 비트 = 32클록 (5/4배 빠름)
# 받을 때는 8클록마다 한 번씩 표본을 떠서 비트 하나에 4표본, 32표본 × 3워드
@rp2.asm_pio(set_init=rp2.PIO.OUT_HIGH, out_shiftdir=rp2.PIO.SHIFT_LEFT,
             in_shiftdir=rp2.PIO.SHIFT_LEFT, autopush=True, push_thresh=32)
def _dshot_bidir():
    wrap_target()
    pull(block)                                 # 보낼 프레임 (위 16비트)
    set(pindirs, 1)
    set(y, 15)
    label("bit")
    out(x, 1)                                   # 1  HIGH (쉼)
    set(pins, 0) [13]                           # 14 LOW (뒤집힌 펄스)
    jmp(not_x, "zero")                          # 1  LOW  → 0 비트는 LOW 15
    nop() [14]                                  # 15 LOW  → 1 비트는 LOW 30
    set(pins, 1) [7]                            # 8  HIGH
    jmp(y_dec, "bit")                           # 1  HIGH → 합계 40
    jmp("rx")
    label("zero")
    set(pins, 1) [22]                           # 23 HIGH
    jmp(y_dec, "bit")                           # 1  HIGH → 합계 40
    label("rx")
    set(pindirs, 0)                             # 입력으로 바꾸고 응답을 기다린다
    pull(block)                                 # 기다릴 횟수 (2클록씩)
    mov(x, osr)
    label("wait")
    jmp(pin, "high")
    jmp("start")                                # LOW가 오면 응답 시작
    label("high")
    jmp(x_dec, "wait")
    jmp("end")                                  # 시간 초과: 아무것도 넣지 않는다
    label("start")
    set(x, 2)                                   # 32표본 × 3워드
    label("word")
    set(y, 31)
    label("sample")
    in_(pins, 1) [6]                            # 7
    jmp(y_dec, "sample")                        # 1  → 표본 간격 8클록
    jmp(x_dec, "word")
    label("end")
    set(pins, 1)
    set(pindirs, 1)                             # 다시 출력 (HIGH로 쉼)
    wrap()


_GCR = {0x19: 0, 0x1B: 1, 0x12: 2, 0x13: 3, 0x1D: 4, 0x15: 5, 0x16: 6, 0x17: 7,
        0x1A: 8, 0x09: 9, 0x0A: 10, 0x0B: 11, 0x1E: 12, 0x0D: 13, 0x0E: 14, 0x0F: 15}


def samples_to_raw(words, per_bit=4, nbits=21):
    """표본(1워드 = 32표본)을 같은 레벨이 이어진 길이로 나눠 비트 21개로 바꾼다."""
    s = "".join("{:032b}".format(w) for w in words)
    raw = n = i = 0
    while n < nbits and i < len(s):
        c = s[i]
        j = i
        while j < len(s) and s[j] == c:
            j += 1
        k = min(max(1, (j - i + per_bit // 2) // per_bit), nbits - n)
        for _ in range(k):
            raw = (raw << 1) | (c == "1")
        n += k
        i = j
    return raw if n == nbits else None


def decode_erpm_period(raw):
    """21비트 응답 → 전기 회전 주기(µs). 오류면 None, 멈춰 있으면 0."""
    gcr = (raw ^ (raw >> 1)) & 0xFFFFF          # 차분 부호를 푼다 (레벨이 바뀐 곳이 1)
    v = 0
    for shift in (15, 10, 5, 0):
        nib = _GCR.get((gcr >> shift) & 0x1F)
        if nib is None:
            return None
        v = (v << 4) | nib
    c = v ^ (v >> 8)
    c ^= c >> 4
    if c & 0x0F != 0x0F:                       # 뒤집힌 XOR 체크섬
        return None
    d = v >> 4                                  # eee mmmmmmmmm
    period = (d & 0x1FF) << (d >> 9)
    return 0 if period >= 65408 or period == 0 else period


class DShotBidir:
    def __init__(self, pin, speed=300, sm_id=0, timeout_us=120):
        self.pin = Pin(pin, Pin.IN, Pin.PULL_UP)
        f = speed * 1000 * 40
        self.sm = rp2.StateMachine(sm_id, _dshot_bidir, freq=f, set_base=self.pin,
                                   in_base=self.pin, jmp_pin=self.pin)
        self.wait = timeout_us * f // 2_000_000
        self.errors = 0
        self.sm.active(1)

    def send(self, value, telemetry=0):
        """프레임을 보내고 응답(전기 회전 주기 µs)을 돌려준다. 응답이 없거나 깨지면 None."""
        while self.sm.rx_fifo():
            self.sm.get()                       # 지난번에 남은 표본을 버린다
        self.sm.put(frame(value, telemetry, inverted=True) << 16)
        self.sm.put(self.wait)
        time.sleep_us(150)                      # 보내기 + 응답 대기 + 받기
        if self.sm.rx_fifo() < 3:
            return None
        words = [self.sm.get() for _ in range(3)]
        raw = samples_to_raw(words)
        p = decode_erpm_period(raw) if raw is not None else None
        if p is None:
            self.errors += 1
        return p

    def throttle(self, t):
        return self.send(throttle_value(t))

    def arm(self, ms=500):
        t_end = time.ticks_add(time.ticks_ms(), ms)
        while time.ticks_diff(t_end, time.ticks_ms()) > 0:
            self.send(0)
            time.sleep_ms(1)

    def deinit(self):
        self.sm.active(0)


def period_to_rpm(period_us, pole_pairs):
    """전기 회전 주기(µs) → 기계 회전수(rpm)."""
    if not period_us:
        return 0
    return 60_000_000 // (period_us * pole_pairs)
