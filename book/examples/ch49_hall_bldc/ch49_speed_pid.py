# ch49_speed_pid.py — 홀 신호로 잰 회전수를 PID로 목표에 맞춘다
import time
from bldc import Driver3PWM, HallSensor, HallBLDC, load_cal
from pid import PID

PWM_PINS = (10, 11, 12)
EN_PIN = 13
HALL_PINS = (18, 19, 20)
POLE_PAIRS = 4
TARGETS = (300, 900, 600, 0)         # 목표 회전수 (rpm), 4초씩
DT_MS = 20

drv = Driver3PWM(PWM_PINS, EN_PIN)
hall = HallSensor(HALL_PINS)
m = HallBLDC(drv, hall, load_cal(), POLE_PAIRS)
pid = PID(kp=0.0002, ki=0.002, out_min=0.0, out_max=0.8)

try:
    m.start()
    for target in TARGETS:
        pid.reset()
        t_end = time.ticks_add(time.ticks_ms(), 4000)
        n = 0
        while time.ticks_diff(t_end, time.ticks_ms()) > 0:
            rpm = m.rpm()
            u = pid.update(target, rpm, DT_MS / 1000) if target else 0.0
            m.set(u)
            if n % 25 == 0:                          # 0.5초마다 출력
                print(f"목표 {target:4d}  측정 {rpm:6.0f} rpm  전압 {u * 100:4.0f}%")
            n += 1
            time.sleep_ms(DT_MS)
finally:
    m.stop()
