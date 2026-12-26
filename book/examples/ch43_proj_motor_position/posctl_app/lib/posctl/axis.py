# axis.py — 엔코더 모터 축 하나를 하드 타이머 인터럽트로 제어한다 (43.3절)
"""인터럽트(_tick)는 10ms마다: 엔코더 읽기 → law.step() → 모터 출력 → 기록.
메인 프로그램은 공유 배열 S의 칸을 읽고 쓰는 메서드(move_to, stop, ...)만 쓴다.
"""
from machine import Pin, PWM, Timer, disable_irq, enable_irq
import array
import time
import rp2
from encoder_pio import EncoderPIO          # 18장
from posctl import law, logic

# exec("mov(isr, x)")는 부를 때마다 문자열을 해석하며 메모리를 할당한다. 미리 숫자로 바꿔 둔다
_MOV = rp2.asm_pio_encode("mov(isr, x)", 0)
_PUSH = rp2.asm_pio_encode("push()", 0)
_ZERO = rp2.asm_pio_encode("set(x, 0)", 0)
TICK_US = logic.TICK_MS * 1000
LOG_N = 256                                 # 기록 버퍼: 2.56초 (2의 거듭제곱)


class Axis:
    def __init__(self, cfg, pwm, in1, in2, stby, enc_a, enc_b, estop, min_duty=0.15, sm_id=0):
        self.in1 = Pin(in1, Pin.OUT, value=0)
        self.in2 = Pin(in2, Pin.OUT, value=0)
        self.pwm = PWM(Pin(pwm), freq=20_000, duty_u16=0)
        self.stby = Pin(stby, Pin.OUT, value=0)             # 준비가 끝날 때까지 드라이버를 꺼 둔다
        self.estop = Pin(estop, Pin.IN, Pin.PULL_UP)        # 누르면 0
        self.min_u16 = int(min_duty * 65535)                # 데드 존 보정 (18.5절)
        self.enc = EncoderPIO(enc_a, enc_b, sm_id)
        self.sm = self.enc.sm
        self.buf = array.array("i", [0])                    # 엔코더 값을 받을 자리
        self.S = array.array("i", [0] * law.N)
        self.log = array.array("i", [0] * (3 * LOG_N))      # (위치, 기준 위치, 출력) × 256
        self.timer = None
        self.set_gains(cfg)
        self.estop.irq(self._estop, Pin.IRQ_FALLING, hard=True)

    # ---- 인터럽트 안: 정수만, 할당 없음 ------------------------------------------
    def _estop(self, pin):
        self.stby.value(0)                                  # 제어 주기를 기다리지 않고 바로 끈다
        law.fault(self.S, law.F_ESTOP)                      # 잡음으로 핀이 바로 1로 돌아가도 고장을 남긴다

    def _drive(self, u):
        if u == 0:                                          # 브레이크 (18.4절)
            self.in1.value(1)
            self.in2.value(1)
            self.pwm.duty_u16(65535)
            return
        if u > 0:
            self.in1.value(1)
            self.in2.value(0)
        else:
            self.in1.value(0)
            self.in2.value(1)
            u = -u
        self.pwm.duty_u16(self.min_u16 + (65535 - self.min_u16) * u // 10000)

    def _tick(self, t):
        S = self.S
        now = time.ticks_us()
        late = time.ticks_diff(now, S[law.DUE])            # 정해진 시각보다 얼마나 늦게 시작했나
        S[law.DUE] = time.ticks_add(S[law.DUE], TICK_US)
        if late > S[law.LATE]:
            S[law.LATE] = late
        sm = self.sm
        sm.exec(_MOV)                                       # 엔코더 값(PIO의 X)을 꺼낸다 (18.8절)
        sm.exec(_PUSH)
        sm.get(self.buf)                                    # 새 정수 객체를 만들지 않고 배열에 받는다
        stop = self.estop.value() == 0
        u = law.step(S, self.buf[0], stop)
        if stop:
            self.stby.value(0)
        self._drive(u)
        k = S[law.HEAD]
        j = (k & (LOG_N - 1)) * 3
        L = self.log
        L[j] = S[law.POS]
        L[j + 1] = S[law.REF] >> 8
        L[j + 2] = u
        S[law.HEAD] = (k + 1) & 0x1FFFFFFF
        busy = time.ticks_diff(time.ticks_us(), now)
        if busy > S[law.BUSY]:
            S[law.BUSY] = busy

    # ---- 메인 프로그램 쪽 --------------------------------------------------------
    def start(self, zero=True):
        """제어를 시작한다. zero=True면 지금 위치를 원점(0°)으로 삼는다."""
        S = self.S
        if zero:
            self.sm.exec(_ZERO)
            pos = 0
        else:
            pos = self.enc.read()                           # 타이머가 멈춰 있으니 함께 쓰는 곳이 없다
        for i in (law.VREF, law.VEL, law.INTEG, law.OUT, law.STATE, law.FAULT,
                  law.FE_N, law.ST_N, law.LATE, law.BUSY):
            S[i] = 0
        S[law.POS] = pos
        S[law.TGT] = S[law.REF] = pos * 256
        S[law.HB] = logic.HB_TICKS
        S[law.DUE] = time.ticks_add(time.ticks_us(), TICK_US)
        if self.estop.value():
            self.stby.value(1)
        self.timer = Timer(mode=Timer.PERIODIC, period=logic.TICK_MS, callback=self._tick, hard=True)

    def feed(self):
        """메인 프로그램이 살아 있음을 알린다. 1초 넘게 부르지 않으면 인터럽트가 모터를 멈춘다."""
        self.S[law.HB] = logic.HB_TICKS

    def state(self):
        return self.S[law.STATE]

    def move_to(self, deg):
        if self.S[law.STATE] == law.FAULTED:
            raise RuntimeError("고장 상태")
        self.S[law.TGT] = logic.deg_to_q8(deg)              # 한 칸 쓰기는 한 번에 끝난다

    def stop(self):
        """감속해 멈춘다: 지금 속도로 멈출 수 있는 가장 가까운 곳을 목표로 바꾼다."""
        S = self.S
        st = disable_irq()
        v = S[law.VREF]
        d = v * v // (2 * S[law.ACC]) + abs(v)
        S[law.TGT] = S[law.REF] + (d if v > 0 else -d)
        enable_irq(st)

    def zero(self):
        """지금 위치를 0°로. 멈춰 있을 때만."""
        if self.S[law.STATE] != law.IDLE:
            raise RuntimeError("정지 상태가 아님")
        S = self.S
        st = disable_irq()                                  # 인터럽트도 같은 상태 기계를 쓴다
        self.sm.exec(_ZERO)
        for i in (law.TGT, law.REF, law.POS, law.VEL, law.INTEG):
            S[i] = 0
        enable_irq(st)

    def clear(self):
        """고장을 해제한다. 목표를 지금 위치로 바꿔 옛 목표로 갑자기 움직이지 않게 한다."""
        if self.estop.value() == 0:
            raise RuntimeError("비상 정지 버튼이 눌려 있음")
        if self.timer is None:                              # 제어 주기가 멈췄었다: 위치를 이어서 다시 시작한다
            self.start(zero=False)
            return
        S = self.S
        st = disable_irq()
        S[law.TGT] = S[law.REF] = S[law.POS] * 256
        for i in (law.VREF, law.INTEG, law.OUT, law.FE_N, law.ST_N, law.FAULT):
            S[i] = 0
        S[law.HB] = logic.HB_TICKS
        S[law.STATE] = law.IDLE
        enable_irq(st)
        self.stby.value(1)

    def set_gains(self, cfg):
        g = logic.gains_to_int(cfg)                         # 실수 계산은 여기서 끝낸다
        st = disable_irq()                                  # 여러 칸을 한꺼번에 바꾼다
        for k, v in g.items():
            self.S[k] = v
        enable_irq(st)

    def kill(self, code=law.F_TIMER):
        """제어 주기가 멈췄을 때: 타이머를 멈추고 드라이버를 끈다."""
        if self.timer:
            self.timer.deinit()
            self.timer = None
        self.stby.value(0)
        self.pwm.duty_u16(0)
        law.fault(self.S, code)

    def samples(self, since):
        """since 다음부터 쌓인 기록 (seq, [[위치°, 기준°, 출력%], ...]). 인터럽트를 막지 않고 복사한다."""
        head = self.S[law.HEAD]
        n = (head - since) & 0x1FFFFFFF
        if n > LOG_N - 8:                                   # 너무 오래됐다: 최근 것만
            n = LOG_N - 8
        out = []
        L = self.log
        for k in range(head - n, head):
            j = (k & (LOG_N - 1)) * 3
            out.append((L[j], L[j + 1], L[j + 2]))
        # 복사하는 동안 덮어쓴 앞쪽은 버린다
        drop = ((self.S[law.HEAD] - head) & 0x1FFFFFFF) - (LOG_N - n)
        if drop > 0:
            out = out[drop:]
        c = 360 / logic.CPR
        return head, [[round(p * c, 1), round(r * c, 1), round(u / 100)] for p, r, u in out]

    def report(self):
        return logic.report(self.S)

    def deinit(self):
        if self.timer:
            self.timer.deinit()
            self.timer = None
        self.stby.value(0)
        self.pwm.duty_u16(0)
        self.enc.deinit()
