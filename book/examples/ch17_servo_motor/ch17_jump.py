# ch17_jump.py — 캘리브레이션한 범위의 양 끝을 한 번에 오가며 움직임과 전원 상태를 관찰한다
import time
from servo import Servo, load_cal

SERVO_PIN = 4

sv = Servo(SERVO_PIN, *load_cal("sg90"))     # (min_us, max_us, 실제 각도)

try:
    for i in range(6):
        deg = sv.max_angle if i % 2 == 0 else 0
        start = time.ticks_ms()
        sv.angle(deg)                    # 목표 펄스를 바로 보낸다
        print(f"{deg:3.0f}°로 이동 명령 ({time.ticks_diff(time.ticks_ms(), start)} ms)")
        time.sleep(1.5)
finally:
    sv.relax()
