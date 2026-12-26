# ch48_belt.py — 벨트를 정한 속도로 돌리고 mm_per_count를 잰다 (48.2절)
# 보드에 line_app/lib/line/ 과 책 저장소 lib/encoder_pio.py를 올린 뒤 실행한다.
# 1) 벨트에 펜으로 표시하고, 표시가 S1 기둥 앞에 오게 둔다
# 2) 실행하면 벨트가 1000mm(계산값)를 가고 멈춘다. 표시가 실제로 간 거리를 자로 잰다
# 3) 새 mm_per_count = 지금 값 × 실제 거리 / 1000 을 /settings.json에 적는다
import time
from line.config import DEFAULTS
from settings import Settings                   # 28장: /settings.json에 고친 값(mm_per_count 등)을 쓴다
from line.belt import Belt

BELT = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9, "enc_a": 18, "enc_b": 19}
SPEED = 80                                  # mm/s
GOAL = 1000                                 # mm

cfg = Settings("/settings.json", DEFAULTS).data
belt = Belt(cfg, **BELT)
belt.start()
belt.run(SPEED)
try:
    t0 = time.ticks_ms()
    while belt.pos_mm() < GOAL - SPEED ** 2 / (2 * cfg["accel"]):     # 멈추는 거리 v²/2a(16mm)만큼 미리 멈춘다
        belt.feed()
        print("{:6.0f}ms  위치 {:7.1f}mm  속도 {:5.1f}mm/s  출력 {:4.1f}%".format(
            time.ticks_diff(time.ticks_ms(), t0), belt.pos_mm(), belt.speed_mm_s(), belt.duty()))
        time.sleep_ms(200)
    belt.stop()
    for _ in range(10):                     # 멈출 때까지 기다린다
        belt.feed()
        time.sleep_ms(100)
    print("멈춤. 계산한 거리 {:.1f}mm, 지금 mm_per_count {:.5f}".format(belt.pos_mm(), cfg["mm_per_count"]))
    print("자로 잰 거리를 d라 하면 새 값 = {:.5f} × d / {:.1f}".format(cfg["mm_per_count"], belt.pos_mm()))
finally:
    belt.kill()
