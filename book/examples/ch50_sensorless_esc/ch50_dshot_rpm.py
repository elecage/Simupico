# ch50_dshot_rpm.py — 양방향 DShot으로 회전수를 받아, 스로틀을 계단처럼 바꿀 때 90%에 이르는 시간을 잰다
import time
from dshot import DShotBidir, period_to_rpm

ESC_PIN = 16
POLE_PAIRS = 7                       # 극 14개(12N14P) 드론 모터
STEPS = (0.05, 0.15, 0.05, 0.0)      # 스로틀 계단, 1.5초씩
HOLD_MS = 1500

esc = DShotBidir(ESC_PIN, speed=300)

try:
    esc.arm(1000)
    rpm = 0
    for t in STEPS:
        log = []                                     # (경과 ms, rpm)
        rpm_start = rpm
        start = time.ticks_ms()
        while time.ticks_diff(time.ticks_ms(), start) < HOLD_MS:
            p = esc.throttle(t)
            if p is not None:
                rpm = period_to_rpm(p, POLE_PAIRS)
                log.append((time.ticks_diff(time.ticks_ms(), start), rpm))
            time.sleep_ms(1)
        goal = rpm_start + 0.9 * (rpm - rpm_start)   # 변화량의 90%
        up = rpm >= rpm_start
        t90 = next((ms for ms, r in log if (r >= goal if up else r <= goal)), None)
        print(f"스로틀 {t * 100:4.1f}%: {rpm_start:6d} → {rpm:6d} rpm, 90%까지 {t90} ms, 응답 오류 {esc.errors}")
finally:
    for _ in range(100):
        esc.send(0)
        time.sleep_ms(2)
    esc.deinit()
