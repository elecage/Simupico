# ch50_rpm_hold.py — 양방향 DShot의 회전수를 되먹임해, 전압이 바뀌어도 회전수를 일정하게 유지한다
import time
from dshot import DShotBidir, period_to_rpm
from pid import PID

ESC_PIN = 16
POLE_PAIRS = 7
TARGETS = (3000, 6000, 4000)         # 목표 회전수 (rpm), 3초씩
LIMIT = 0.25                         # 스로틀 상한

esc = DShotBidir(ESC_PIN, speed=300)
pid = PID(kp=0.00002, ki=0.0002, out_min=0.0, out_max=LIMIT)

try:
    esc.arm(1000)
    t_out = 0.0
    rpm = 0
    for target in TARGETS:
        start = time.ticks_ms()
        last = start
        n = 0
        while time.ticks_diff(time.ticks_ms(), start) < 3000:
            p = esc.throttle(t_out)
            if p is not None:
                rpm = period_to_rpm(p, POLE_PAIRS)
            now = time.ticks_ms()
            dt = time.ticks_diff(now, last) / 1000
            last = now
            if dt > 0:
                t_out = pid.update(target, rpm, dt)
            if n % 250 == 0:
                print(f"목표 {target:5d}  측정 {rpm:6d} rpm  스로틀 {t_out * 100:4.1f}%")
            n += 1
            time.sleep_ms(1)
finally:
    for _ in range(100):
        esc.send(0)
        time.sleep_ms(2)
    esc.deinit()
