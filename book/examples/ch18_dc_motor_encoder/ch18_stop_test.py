# ch18_stop_test.py — 최고 속도에서 브레이크와 코스팅으로 멈출 때 더 돈 거리와 시간을 잰다
import time
from motor import Motor
from encoder_pio import EncoderPIO

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400

m = Motor(PWMA, AIN1, AIN2, STBY)
enc = EncoderPIO(ENC_A, ENC_B)

try:
    for name in ("brake", "coast"):
        m.speed(1.0)
        time.sleep(1)
        start = enc.read()
        t0 = time.ticks_ms()
        getattr(m, name)()               # m.brake() 또는 m.coast()
        last, still = start, 0
        while still < 5:                 # 50ms 동안 카운트가 변하지 않으면 멈춘 것으로 본다
            time.sleep_ms(10)
            c = enc.read()
            still = still + 1 if c == last else 0
            last = c
        ms = time.ticks_diff(time.ticks_ms(), t0) - 50
        turns = (last - start) / COUNTS_PER_REV
        print(f"{name}: 멈출 때까지 {ms} ms, {turns * 360:.0f}° 더 돎")
        time.sleep(1)
finally:
    m.deinit()
    enc.deinit()
