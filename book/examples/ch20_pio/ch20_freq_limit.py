# ch20_freq_limit.py — 상태 머신 클럭으로 쓸 수 있는 범위를 확인한다
from machine import Pin, freq
import rp2


@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)
def nothing():
    set(pins, 0)


cpu = freq()
print("시스템 클럭 {}Hz, 가장 낮은 상태 머신 클럭 약 {:.0f}Hz".format(cpu, cpu / 65536))
for f in (2000, 2300, 10_000, cpu):
    try:
        sm = rp2.StateMachine(0, nothing, freq=f, set_base=Pin(15))
        print(f, "Hz: 됨")
    except ValueError as e:
        print(f, "Hz:", e)
rp2.StateMachine(0).active(0)
