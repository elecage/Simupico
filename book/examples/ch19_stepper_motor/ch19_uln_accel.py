# ch19_uln_accel.py — 가감속으로 28BYJ-48을 움직이고, 그동안 다른 일(위치 출력)도 한다
import time
from stepper import ULN2003Stepper

IN_PINS = (15, 14, 13, 12)
STEPS_PER_REV = 4076                 # 하프 스텝 실측값 (감속비 63.68:1)

m = ULN2003Stepper(IN_PINS, half=True, max_speed=900, accel=1500)
targets = (STEPS_PER_REV, 0, STEPS_PER_REV // 4, -STEPS_PER_REV // 2, 0)

try:
    for t in targets:
        m.move_to(t)
        last = time.ticks_ms()
        while m.run():                   # 스텝 시각이 될 때마다 한 스텝씩
            if time.ticks_diff(time.ticks_ms(), last) >= 500:
                last = time.ticks_ms()
                print(f"  위치 {m.pos:6d}  속도 {m.v:6.0f} 스텝/초")
        print(f"도착 {m.pos} ({m.pos * 360 / STEPS_PER_REV:.1f}°)")
        time.sleep(1)
finally:
    m.release()
