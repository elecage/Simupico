# ch45_logic.py — PIO로 핀 8개를 1MS/s로 읽는다. 옮기는 일을 CPU가 할까, DMA가 할까 (45.4절)
# 배선 (그림 45-2): 시험 신호 PWM(GP15) → 로직 채널 1(GP3)
from machine import Pin, PWM, mem32
import rp2
import time

DMA = False                     # False: sm.get()으로 CPU가 옮긴다 (기본 예제). True: DMA (개선 예제)
N, RATE = 16384, 1_000_000
PIO0_FDEBUG = 0x50200000 + 0x08 # RXSTALL 비트(0~3): FIFO가 가득 차서 상태 머신이 멈춘 적이 있다

pwm = PWM(Pin(15), freq=1000, duty_u16=int(0.3 * 65535))
buf = bytearray(N)
for k in range(8):
    Pin(2 + k, Pin.IN)                          # RP2350은 리셋 뒤 핀 입력이 꺼져 있다. 입력으로 설정해야 PIO가 읽는다
mem32[PIO0_FDEBUG] = 0xF                        # 1을 써서 지운다

if not DMA:
    @rp2.asm_pio(in_shiftdir=rp2.PIO.SHIFT_RIGHT, autopush=True, push_thresh=32,
                 fifo_join=rp2.PIO.JOIN_RX)
    def la():
        wrap_target()
        in_(pins, 8)
        wrap()

    sm = rp2.StateMachine(0, la, freq=RATE, in_base=Pin(2))
    t0 = time.ticks_us()
    sm.active(1)
    for i in range(0, N, 4):
        w = sm.get()                            # 32비트 = 샘플 4개
        buf[i], buf[i + 1], buf[i + 2], buf[i + 3] = w & 0xFF, (w >> 8) & 0xFF, (w >> 16) & 0xFF, w >> 24
    sm.active(0)
    stalled = mem32[PIO0_FDEBUG] & 1
else:
    from scope.logic import Logic
    la = Logic(2)
    t0 = time.ticks_us()
    la.start(buf, RATE)
    while la.busy():
        pass
    la.stop()
    stalled = mem32[PIO0_FDEBUG] & 1
dt = time.ticks_diff(time.ticks_us(), t0)

rises = [i for i in range(1, N) if buf[i] & 2 and not buf[i - 1] & 2]     # 채널 1
period = (rises[-1] - rises[0]) / (len(rises) - 1) if len(rises) > 1 else 0
print("{}개를 {}µs에 모음 (예상 {}µs), FIFO 멈춤 {}".format(N, dt, N * 1_000_000 // RATE, stalled))
print("PWM 주기 {:.1f}샘플 → {:.1f}Hz (실제 1000Hz)".format(period, RATE / period if period else 0))
