# ch49_position.py — 홀 변화 수를 위치로 삼아 정해진 칸만큼 돌고 멈춘다 (로봇 관절의 기초)
import time
from bldc import Driver3PWM, HallSensor, HallBLDC, load_cal

PWM_PINS = (10, 11, 12)
EN_PIN = 13
HALL_PINS = (18, 19, 20)
POLE_PAIRS = 4
COUNTS_PER_REV = 6 * POLE_PAIRS      # 기계 1회전의 홀 변화 수 (극 쌍 4 → 24칸, 15°)
TARGETS = (COUNTS_PER_REV, -COUNTS_PER_REV // 2, 0)
KP = 0.04                            # 위치 오차 1칸당 전압
U_MIN, U_MAX = 0.08, 0.3             # 정지 마찰을 넘는 최소 전압, 최대 전압

drv = Driver3PWM(PWM_PINS, EN_PIN)
hall = HallSensor(HALL_PINS)
m = HallBLDC(drv, hall, load_cal(), POLE_PAIRS)

try:
    m.start()
    for target in TARGETS:
        t_end = time.ticks_add(time.ticks_ms(), 3000)
        while time.ticks_diff(t_end, time.ticks_ms()) > 0:
            err = target - m.count
            if err == 0:
                m.set(0.0)                           # 목표 칸에 들어오면 힘을 뺀다
            else:
                u = min(max(abs(err) * KP, U_MIN), U_MAX)
                m.set(u, 1 if err > 0 else -1)
            time.sleep_ms(10)
        print(f"목표 {target:4d}칸  도착 {m.count:4d}칸 ({m.count * 360 / COUNTS_PER_REV:6.1f}°)")
finally:
    m.stop()
