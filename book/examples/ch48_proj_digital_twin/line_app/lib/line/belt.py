# line/belt.py — 컨베이어 벨트: 하드 타이머 인터럽트로 속도를 제어하고 (시각, 위치)를 기록한다 (48.2절)
"""43장의 axis.py와 같은 구조. 인터럽트(_tick)는 10ms마다 엔코더 읽기 → law.step() → 모터 출력 → 기록.

메인 프로그램 쪽
  belt.run(mm_s) / belt.stop()     목표 속도
  belt.pos_mm()                    벨트가 지금까지 움직인 거리 (벨트 주행 거리계)
  belt.pos_at(t_us)                시각 t_us에 벨트가 있던 위치: 기록 두 개 사이를 직선으로 잇는다
"""
from machine import Pin, PWM, Timer, disable_irq, enable_irq
import array
import time
import rp2
from encoder_pio import EncoderPIO          # 18장
from line import law
from line.config import TICK_MS, gains_to_int, mm_s_to_q8
from line.postime import interp

_MOV = rp2.asm_pio_encode("mov(isr, x)", 0)  # 43장: 미리 숫자로 바꿔 두어 인터럽트에서 할당하지 않는다
_PUSH = rp2.asm_pio_encode("push()", 0)
_ZERO = rp2.asm_pio_encode("set(x, 0)", 0)
LOG_N = 1024                                # 기록: 10.24초 (2의 거듭제곱). MQTT 다시 연결로 메인이 몇 초 멈춰도 덮는다
REBASE = 1 << 27                            # 엔코더 값이 이만큼 커지면 0으로 돌리고 BASE에 더한다
HB_TICKS = 700                              # 메인 프로그램이 7초 넘게 멈추면 벨트를 세운다 (MQTT 연결 시도 최대 2초보다 넉넉하게)


class Belt:
    def __init__(self, cfg, pwm, in1, in2, stby, enc_a, enc_b, min_duty=0.15, sm_id=0):
        self.cfg = cfg
        self.in1 = Pin(in1, Pin.OUT, value=1)
        self.in2 = Pin(in2, Pin.OUT, value=0)               # 한쪽으로만 돈다
        self.pwm = PWM(Pin(pwm), freq=20_000, duty_u16=0)
        self.stby = Pin(stby, Pin.OUT, value=0)
        self.min_u16 = int(min_duty * 65535)
        self.enc = EncoderPIO(enc_a, enc_b, sm_id)
        self.sm = self.enc.sm
        self.buf = array.array("i", [0])
        self.S = array.array("i", [0] * law.N)
        self.T = array.array("i", [0] * LOG_N)              # 기록: 시각 (ticks_us)
        self.P = array.array("i", [0] * LOG_N)              # 기록: 엔코더 위치
        self.base = 0                                       # 0으로 돌릴 때마다 더해 둔 카운트 (파이썬 정수)
        self.timer = None
        st = disable_irq()
        for k, v in gains_to_int(cfg).items():
            self.S[k] = v
        enable_irq(st)

    # ---- 인터럽트 안: 정수만, 할당 없음 ------------------------------------------
    def _tick(self, t):
        S = self.S
        now = time.ticks_us()
        late = time.ticks_diff(now, S[law.DUE])
        S[law.DUE] = time.ticks_add(S[law.DUE], TICK_MS * 1000)
        if late > S[law.LATE]:
            S[law.LATE] = late
        sm = self.sm
        sm.exec(_MOV)
        sm.exec(_PUSH)
        sm.get(self.buf)
        pos = self.buf[0]
        u = law.step(S, pos)
        if u == 0:
            self.pwm.duty_u16(0)
        else:
            self.pwm.duty_u16(self.min_u16 + (65535 - self.min_u16) * u // 10000)
        k = S[law.HEAD]
        j = k & (LOG_N - 1)
        self.T[j] = now
        self.P[j] = pos
        S[law.HEAD] = (k + 1) & 0x1FFFFFFF

    # ---- 메인 프로그램 쪽 --------------------------------------------------------
    def start(self):
        S = self.S
        self.sm.exec(_ZERO)
        for i in (law.VSP, law.VREF, law.VEL, law.POS, law.INTEG, law.OUT, law.STATE, law.FAULT,
                  law.ST_N, law.LATE):
            S[i] = 0
        S[law.HB] = HB_TICKS
        S[law.DUE] = time.ticks_add(time.ticks_us(), TICK_MS * 1000)
        self.stby.value(1)
        self.timer = Timer(mode=Timer.PERIODIC, period=TICK_MS, callback=self._tick, hard=True)

    def feed(self):
        """메인 프로그램이 살아 있음을 알린다."""
        self.S[law.HB] = HB_TICKS

    def run(self, mm_s):
        if self.S[law.STATE] == law.FAULTED:
            raise RuntimeError("고장 상태")
        self.S[law.VSP] = mm_s_to_q8(self.cfg, mm_s)         # 한 칸 쓰기는 한 번에 끝난다

    def stop(self):
        self.S[law.VSP] = 0

    def clear(self):
        """고장을 해제한다. 멈춘 채로 다시 시작한다."""
        S = self.S
        st = disable_irq()
        for i in (law.VSP, law.VREF, law.INTEG, law.OUT, law.ST_N, law.FAULT):
            S[i] = 0
        S[law.HB] = HB_TICKS
        S[law.STATE] = law.RUN
        enable_irq(st)

    def rebase(self):
        """엔코더 값이 커지면(약 6km마다) 0으로 돌린다. 작은 정수(±2^30) 안에 두어 인터럽트가 할당하지 않게.
        PIO의 지금 값을 읽고 0으로 만든 뒤 그만큼을 빼므로 그 사이의 카운트도 잃지 않는다.
        인터럽트를 막고 기록 1024칸을 고치는 동안(수 ms) 센서 시각이 늦을 수 있지만, 80mm/s에서 약 21시간에 한 번이다."""
        if self.S[law.POS] < REBASE:
            return
        st = disable_irq()
        self.sm.exec(_MOV)
        self.sm.exec(_PUSH)
        self.sm.get(self.buf)
        p = self.buf[0]
        self.sm.exec(_ZERO)
        self.S[law.POS] -= p
        for j in range(LOG_N):
            self.P[j] -= p
        self.base += p
        enable_irq(st)

    def counts(self):
        return self.base + self.S[law.POS]

    def pos_mm(self):
        return self.counts() * self.cfg["mm_per_count"]

    def speed_mm_s(self):
        return self.S[law.VEL] / 256 * self.cfg["mm_per_count"] * 1000 / TICK_MS

    def duty(self):
        return self.S[law.OUT] / 100

    def pos_at(self, t_us):
        """시각 t_us의 벨트 위치 [mm]. 기록에서 t_us를 사이에 둔 두 칸을 찾아 직선으로 잇는다."""
        head = self.S[law.HEAD]                             # 복사하지 않고 읽는다. 읽는 동안 가장 오래된 칸만 바뀔 수 있다
        c = interp(self.T, self.P, head, LOG_N, t_us, lambda a, b: time.ticks_diff(b, a))
        base = self.base
        return None if c is None else (base + c) * self.cfg["mm_per_count"]

    def state(self):
        return self.S[law.STATE], self.S[law.FAULT]

    def kill(self, code=law.F_TIMER):
        if self.timer:
            self.timer.deinit()
            self.timer = None
        self.stby.value(0)
        self.pwm.duty_u16(0)
        law.fault(self.S, code)
