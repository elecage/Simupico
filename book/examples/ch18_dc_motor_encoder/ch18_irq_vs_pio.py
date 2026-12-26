# ch18_irq_vs_pio.py — 최고 속도에서 인터럽트 방식과 PIO 방식의 카운트, 남는 CPU 시간을 비교한다
import time
from motor import Motor
from encoder import Encoder
from encoder_pio import EncoderPIO

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
RUN_MS = 3000


def busy_loop(ms):
    """ms 동안 빈 반복문을 몇 번 도는지 센다. CPU가 다른 일을 할 수 있는 정도."""
    n = 0
    end = time.ticks_add(time.ticks_ms(), ms)
    while time.ticks_diff(end, time.ticks_ms()) > 0:
        n += 1
    return n


m = Motor(PWMA, AIN1, AIN2, STBY)
pio = EncoderPIO(ENC_A, ENC_B)                  # 2체배
try:
    base = busy_loop(1000)
    print(f"인터럽트 없이 1초 반복 횟수: {base}")
    for mode in (2, 4):
        irq = Encoder(ENC_A, ENC_B, mode=mode)   # 같은 핀을 인터럽트로도 센다
        pio.reset()
        m.speed(1.0)
        time.sleep_ms(500)                       # 속도가 안정될 때까지
        irq.reset()
        p0 = pio.read()
        n = busy_loop(RUN_MS)
        c_irq, c_pio = irq.read(), pio.read() - p0
        expect = c_pio * mode // 2               # PIO는 2체배이므로 같은 체배로 환산
        m.brake()
        time.sleep_ms(500)
        print(f"{mode}체배: 인터럽트 {c_irq}, PIO 환산 {expect}, 차이 {expect - c_irq}, "
              f"놓친 에지 {irq.errors}, 반복 횟수 {n * 1000 // RUN_MS} ({n * 100 // (base * RUN_MS // 1000)}%)")
        irq.a.irq(None)
        irq.b.irq(None)
finally:
    m.deinit()
    pio.deinit()
