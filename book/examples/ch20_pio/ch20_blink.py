# ch20_blink.py — PIO 상태 머신으로 LED를 10Hz로 깜빡인다. CPU는 다른 일을 한다
from machine import Pin
import rp2
import time
import gc

LED_PIN = 15
SM_FREQ = 3200                      # 상태 머신 클럭 3200Hz → 명령 1클럭 = 312.5µs


@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)
def blink():
    wrap_target()
    set(pins, 1)    [31]            # 켜고 32클럭
    nop()           [31]
    nop()           [31]
    nop()           [31]
    nop()           [31]            # 여기까지 켜진 시간 160클럭 = 50ms
    set(pins, 0)    [31]            # 끄고 32클럭
    nop()           [31]
    nop()           [31]
    nop()           [31]
    nop()           [31]            # 꺼진 시간 160클럭 = 50ms
    wrap()


sm = rp2.StateMachine(0, blink, freq=SM_FREQ, set_base=Pin(LED_PIN))
sm.active(1)                        # 이 순간부터 PIO가 혼자 깜빡인다
print("PIO 깜빡임 시작 (10Hz)")

try:
    for i in range(5):
        print(i, "CPU는 3초 동안 잠잔다")
        time.sleep(3)               # CPU가 멈춰 있어도 LED는 그대로 깜빡인다
        junk = [str(k) for k in range(2000)]
        gc.collect()                # 메모리 정리 중에도 깜빡임은 흔들리지 않는다
finally:
    sm.active(0)
    Pin(LED_PIN, Pin.OUT, value=0)  # 상태 머신을 멈춘 뒤 핀을 끈다
    print("정지")
