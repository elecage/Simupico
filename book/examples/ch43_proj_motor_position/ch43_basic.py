# ch43_basic.py — 18장의 2단 제어(위치 P → 속도 PID)로 0° → 360° → 0° 이동 (Thonny 플로터용)
import time
from motor import Motor                         # 18장
from encoder import SpeedMeter
from encoder_pio import EncoderPIO
from pid import PID

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400
DT_MS = 20
KP_POS, MAX_RPM, TOL_DEG = 3.0, 150, 2.0       # 18.11절과 같은 값
PLAN = ((0, 360), (2000, 0), (4000, 0))         # (시각 ms, 목표 각도)

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=0.15)
enc = EncoderPIO(ENC_A, ENC_B)
meter = SpeedMeter(enc, COUNTS_PER_REV)
speed_pid = PID(0.003, 0.03, 0.0)

t0 = time.ticks_ms()
target = None
try:
    while True:
        now = time.ticks_diff(time.ticks_ms(), t0)
        if now > PLAN[-1][0]:
            break
        tg = [deg for t, deg in PLAN if now >= t][-1]
        if tg != target:
            target = tg
            speed_pid.reset()
        ang = enc.read() * 360 / COUNTS_PER_REV
        rpm = meter.update()
        err = target - ang
        if abs(err) < TOL_DEG:
            u = 0
            m.brake()
            speed_pid.reset()
        else:
            want = max(-MAX_RPM, min(MAX_RPM, KP_POS * err))
            u = speed_pid.update(want, rpm, DT_MS / 1000)
            m.speed(u)
        print("목표:{} 위치:{:.1f} 출력:{:.0f}".format(target, ang, u * 100))
        time.sleep_ms(DT_MS)
finally:
    m.deinit()
    enc.deinit()
