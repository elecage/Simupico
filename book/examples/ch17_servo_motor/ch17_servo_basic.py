# ch17_servo_basic.py — Servo 클래스로 0°에서 180°까지 45°씩 움직인다
import time
from servo import Servo

SERVO_PIN = 4

sv = Servo(SERVO_PIN)            # 기본값: 600µs = 0°, 2400µs = 180° (10µs당 1°)

try:
    for deg in (0, 45, 90, 135, 180, 90):
        sv.angle(deg)
        print(f"{deg:3d}° → {sv.us:.0f} µs")
        time.sleep(1)
finally:
    sv.relax()
