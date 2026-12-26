# ch15_filtered.py — 원래 값과 필터를 거친 값 비교 (Thonny 플로터)
import time
from ultrasonic import HCSR04, DistanceFilter

TRIG_PIN = 3
ECHO_PIN = 2

sensor = HCSR04(TRIG_PIN, ECHO_PIN)
filt = DistanceFilter(n=5, min_cm=2, max_cm=400)

while True:
    d = sensor.distance_cm()            # 실패하면 None
    f = filt.update(d)
    raw = -10 if d is None else d       # 실패는 그래프에서 -10으로 표시
    out = -10 if f is None else f
    print(f"raw:{raw:.1f} filtered:{out:.1f}")
    time.sleep_ms(60)
