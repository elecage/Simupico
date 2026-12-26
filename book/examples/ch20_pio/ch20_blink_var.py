# ch20_blink_var.py — 깜빡이는 주기를 CPU가 FIFO로 보내고, LED 두 개를 따로 깜빡인다
from machine import Pin, ADC
import rp2
import time

LED_PINS = (15, 14)
POT_PIN = 26
SM_FREQ = 10_000                    # 1클럭 = 0.1ms
MIN_S, MAX_S = 0.05, 1.0            # 가변저항으로 정하는 주기 범위(초)


@rp2.asm_pio(set_init=rp2.PIO.OUT_LOW)
def blink_var():
    wrap_target()
    pull(noblock)                   # 새 값이 있으면 가져오고, 없으면 OSR = X (이전 값 유지)
    mov(x, osr)                     # X = 반 주기 카운트 n
    mov(y, x)
    set(pins, 1)
    label("on")
    jmp(y_dec, "on")                # Y가 0이 될 때까지 n+1클럭
    mov(y, x)
    set(pins, 0)
    label("off")
    jmp(y_dec, "off")               # n+1클럭
    wrap()                          # 한 주기 = 2n + 8클럭


def count_for(period_s):
    """주기(초)에 맞는 반 주기 카운트 n. 2n + 8 = 주기 × SM_FREQ에서 구한다."""
    return max(0, int(period_s * SM_FREQ) // 2 - 4)


sms = []
for i, p in enumerate(LED_PINS):
    sm = rp2.StateMachine(i, blink_var, freq=SM_FREQ, set_base=Pin(p))
    sm.put(count_for(1.0))          # 시작 전에 첫 값을 넣어 둔다
    sm.active(1)
    sms.append(sm)
sms[1].put(count_for(1 / 3))        # 두 번째 LED는 3Hz

pot = ADC(POT_PIN)
last = None
try:
    while True:
        r = pot.read_u16() / 65535
        period = MIN_S + (MAX_S - MIN_S) * r
        n = count_for(period)
        if last is None or abs(n - last) > 20:      # 잡음으로 계속 보내지 않게 2ms 이상 바뀔 때만
            if sms[0].tx_fifo() < 4:                # FIFO가 꽉 차 있으면 다음 기회에
                sms[0].put(n)
                last = n
                print("LED1 주기 {:.2f}초 (n={})".format(period, n))
        time.sleep_ms(100)
finally:
    for sm, p in zip(sms, LED_PINS):
        sm.active(0)
        Pin(p, Pin.OUT, value=0)
