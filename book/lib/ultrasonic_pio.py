# ultrasonic_pio.py — 보드의 /lib 폴더에 저장
"""PIO로 초음파 센서의 트리거를 내보내고 에코 펄스 폭을 잰다 (15.6절).

PIO 상태 머신이 2MHz로 동작하며 1µs마다 카운터를 1씩 줄인다.
CPU는 측정을 시작하라고 값 하나를 넣고, 끝난 뒤 결과 하나를 꺼내기만 한다.
PIO 명령의 자세한 뜻은 20장에서 다룬다.
"""
import rp2
from machine import Pin
import time

SM_FREQ = 2_000_000         # 상태 머신 클럭 2MHz → 명령 하나 0.5µs
MAX_COUNT = 30_000          # 최대 30,000µs (약 5m 왕복)


@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)
def _echo_prog():
    pull()                      # CPU가 최대 카운트를 넣을 때까지 기다린다 (측정 시작)
    mov(x, osr)                 # X = 최대 카운트
    set(pins, 1) [19]           # 트리거 HIGH: 1 + 19 = 20클럭 = 10µs
    set(pins, 0)
    wait(1, pin, 0)             # 에코가 HIGH가 될 때까지 기다린다
    label("high")
    jmp(pin, "count")           # 에코가 아직 HIGH면 count로
    jmp("done")                 # LOW가 되었으면 끝
    label("count")
    jmp(x_dec, "high")          # X가 0이 아니면 1 줄이고 반복 (2클럭 = 1µs)
    label("done")
    mov(isr, x)                 # 남은 카운트를 CPU에 보낸다
    push()


class HCSR04PIO:
    """start()로 측정을 시작하고 result()로 결과를 확인한다.

    result(): 측정 중이면 None, 끝났으면 펄스 폭(µs), 실패하면 음수.
    """

    def __init__(self, trig, echo, sm_id=0, max_count=MAX_COUNT):
        echo_pin = Pin(echo, Pin.IN)
        self.echo = echo_pin
        self.max_count = max_count
        self.sm = rp2.StateMachine(sm_id, _echo_prog, freq=SM_FREQ,
                                   set_base=Pin(trig), in_base=echo_pin, jmp_pin=echo_pin)
        self.sm.active(1)
        self.t_start = 0
        self.busy = False

    def start(self):
        """측정을 시작한다. 앞 측정의 에코가 남아 있으면 False."""
        if self.echo.value():
            return False
        while self.sm.rx_fifo():                # 남은 결과를 버린다
            self.sm.get()
        self.t_start = time.ticks_ms()
        self.busy = True
        self.sm.put(self.max_count)
        return True

    def result(self):
        if self.sm.rx_fifo():
            self.busy = False
            left = self.sm.get()
            if left > self.max_count:           # X가 0을 지나 0xFFFFFFFF가 됨: 시간 초과
                return -1
            return self.max_count - left
        if self.busy and time.ticks_diff(time.ticks_ms(), self.t_start) > 2 * self.max_count // 1000:
            self.sm.restart()                   # 에코가 오지 않아 wait에서 멈춘 상태 머신을 처음으로
            self.busy = False
            return -2
        return None
