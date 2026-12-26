# ch18_speed_pid.py — PID로 목표 회전 속도를 유지한다 (Thonny 플로터용)
import time
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO
from pid import PID

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400
DT_MS = 20                       # 제어 주기 (50Hz)
MIN_DUTY = 0.15                  # 18.9절에서 찾은 데드 존
KP, KI, KD = 0.003, 0.03, 0.0    # 18.10절의 순서로 조정한 값
TARGETS = ((0, 100), (2000, 200), (4000, 60), (6000, -120), (8000, 0))   # (시각 ms, 목표 rpm)

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=MIN_DUTY)
enc = EncoderPIO(ENC_A, ENC_B)
meter = SpeedMeter(enc, COUNTS_PER_REV)
pid = PID(KP, KI, KD, out_min=-1.0, out_max=1.0)

start = time.ticks_ms()
next_ms = start
try:
    while True:
        now = time.ticks_diff(time.ticks_ms(), start)
        if now > 10_000:
            break
        target = [v for t, v in TARGETS if now >= t][-1]
        rpm = meter.update()
        u = pid.update(target, rpm, DT_MS / 1000)
        if target == 0 and abs(rpm) < 5:
            pid.reset()
            u = 0
        m.speed(u)
        print(f"목표:{target} 속도:{rpm:.1f} 출력:{u * 100:.0f}")
        next_ms = time.ticks_add(next_ms, DT_MS)
        wait = time.ticks_diff(next_ms, time.ticks_ms())
        if wait > 0:
            time.sleep_ms(wait)
finally:
    m.deinit()
    enc.deinit()
