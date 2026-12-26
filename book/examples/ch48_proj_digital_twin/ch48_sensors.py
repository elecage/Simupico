# ch48_sensors.py — 빛 센서 세 개의 에지를 벨트 위치로 바꿔 보인다 (48.2절)
# 벨트를 돌리고 부품을 하나씩 올린다 (앞 부품이 S3를 지난 뒤에 다음 부품). S1에서 잰 길이와, S1→S2, S1→S3 사이를 벨트가 간 거리가
# 설정(x_s2 - x_s1 = 150, x_s3 - x_s1 = 330)과 맞는지 본다. 다르면 센서 위치를 고치거나 설정을 바꾼다.
import time
from line.config import DEFAULTS
from settings import Settings                   # 28장: /settings.json에 고친 값(mm_per_count 등)을 쓴다
from line.belt import Belt
from line.sensors import Sensors

BELT = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9, "enc_a": 18, "enc_b": 19}
NAMES = ("S1", "S2", "S3")

cfg = Settings("/settings.json", DEFAULTS).data
belt = Belt(cfg, **BELT)
sensors = Sensors((2, 3, 4))
print("지금 가려진 센서:", [NAMES[k] for k in sensors.blocked()], "(아무것도 없어야 한다)")
belt.start()
belt.run(cfg["speed"])
front = {}                                  # 센서별 앞 끝을 본 위치
s1_at = None
try:
    while True:
        belt.feed()
        for t_us, k, blocked in sensors.poll():
            p = belt.pos_at(t_us)
            if p is None:
                continue
            if blocked:
                front[k] = p
                if k == 0:
                    s1_at = p
                elif s1_at is not None:
                    print("  {}: S1에서 {:.1f}mm 뒤".format(NAMES[k], p - s1_at))
            elif k == 0 and 0 in front:
                print("S1: 길이 {:.1f}mm".format(p - front[0]))
        time.sleep_ms(20)
finally:
    belt.kill()
