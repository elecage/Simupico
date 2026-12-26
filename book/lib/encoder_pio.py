# encoder_pio.py — 보드의 /lib 폴더에 저장
"""PIO로 증분형 엔코더를 센다 (18.8절). A의 상승·하강 에지를 세는 2체배.

CPU는 개입하지 않고, read()를 부를 때만 PIO의 X 레지스터 값을 가져온다.
A상과 B상은 번호가 이어진 핀이 아니어도 된다 (A는 in_base, B는 jmp_pin).
"""
from machine import Pin
import rp2


@rp2.asm_pio()
def _quad_x2():
    wrap_target()
    label("top")
    wait(1, pin, 0)                 # A 상승 에지를 기다린다
    jmp(pin, "rise_dec")            # 그 순간 B가 1이면 역방향
    mov(y, invert(x))               # x + 1 = ~(~x - 1). y를 거쳐 x를 한 번에 바꾼다
    jmp(y_dec, "rise_inc")
    label("rise_inc")
    mov(x, invert(y))
    jmp("fall")
    label("rise_dec")
    jmp(x_dec, "fall")              # x - 1 (x가 0이었어도 다음 줄이 fall)
    label("fall")
    wait(0, pin, 0)                 # A 하강 에지를 기다린다
    jmp(pin, "fall_inc")            # 그 순간 B가 1이면 정방향
    jmp(x_dec, "top")               # x - 1
    jmp("top")                      # x가 0이었으면 여기로 온다
    label("fall_inc")
    mov(y, invert(x))
    jmp(y_dec, "fall_inc2")
    label("fall_inc2")
    mov(x, invert(y))
    wrap()


class EncoderPIO:
    def __init__(self, pin_a, pin_b, sm_id=0):
        a = Pin(pin_a, Pin.IN, Pin.PULL_UP)
        b = Pin(pin_b, Pin.IN, Pin.PULL_UP)
        self.sm = rp2.StateMachine(sm_id, _quad_x2, freq=10_000_000, in_base=a, jmp_pin=b)
        self.sm.exec("set(x, 0)")
        self.sm.active(1)

    def read(self):
        """지금까지 센 값(부호 있는 정수)."""
        self.sm.exec("mov(isr, x)")         # 기다리는 중에도 강제로 명령을 실행한다
        self.sm.exec("push()")
        v = self.sm.get()
        return v - (1 << 32) if v & 0x8000_0000 else v

    def reset(self):
        self.sm.exec("set(x, 0)")

    def deinit(self):
        self.sm.active(0)
