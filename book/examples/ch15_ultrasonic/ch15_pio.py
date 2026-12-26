# ch15_pio.py — PIO가 트리거와 에코 시간 측정을 맡고, CPU는 결과만 꺼낸다
import time
from ultrasonic import us_to_cm, MIN_INTERVAL_MS
from ultrasonic_pio import HCSR04PIO

TRIG_PIN = 3
ECHO_PIN = 2

sensor = HCSR04PIO(TRIG_PIN, ECHO_PIN, sm_id=0)

while True:
    if not sensor.start():
        time.sleep_ms(10)
        continue
    t = None
    while t is None:            # 이 반복 안에서 다른 일을 해도 측정은 PIO가 계속한다
        t = sensor.result()
        time.sleep_ms(1)
    if t < 0:
        print("측정 실패:", t)
    else:
        print(f"에코 {t:5d} µs   {us_to_cm(t):6.1f} cm")
    time.sleep_ms(MIN_INTERVAL_MS)
