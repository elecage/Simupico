# ch48_reject_time.py — 기본 예제: 시각으로 불량품을 배출한다 (48.3절)
# S1이 가려져 있던 시간 × 목표 속도로 길이를 재고, 불량품이면
# "가운데가 배출기에 닿을 시각 = S1을 지난 시각 + 거리 / 목표 속도 − 팔이 나가는 시간"에 팔을 내민다.
# 벨트가 일정한 속도로 돌 때는 잘 된다. 버튼(GP16)으로 벨트를 잠깐 세웠다 다시 돌려 보라 (48.3절).
import time
from machine import Pin
from line.config import DEFAULTS
from settings import Settings                   # 28장: /settings.json에 고친 값(mm_per_count 등)을 쓴다
from line.belt import Belt
from line.sensors import Sensors
from line.pusher import Pusher
from servo import Servo, load_cal

BELT = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9, "enc_a": 18, "enc_b": 19}
c = Settings("/settings.json", DEFAULTS).data
belt = Belt(c, **BELT)
sensors = Sensors((2, 3, 4))
pusher = Pusher(Servo(15, *load_cal("pusher")), c, rest=c["push_rest"], out=c["push_out"])
button = Pin(16, Pin.IN, Pin.PULL_UP)
sp = c["speed"]
due = []                                    # (팔을 내밀 시각 ticks_ms, 부품 번호)
s1_t = None
n = 0
run = True
last_btn = 1
belt.start()
belt.run(sp)
try:
    while True:
        belt.feed()
        for t_us, k, blocked in sensors.poll():
            if k != 0:
                continue
            if blocked:
                s1_t = t_us
            elif s1_t is not None:
                dt = time.ticks_diff(t_us, s1_t) / 1e6
                length = dt * sp                    # 목표 속도로 어림한 길이
                n += 1
                good = c["good_len"][0] <= length <= c["good_len"][1]
                print("부품 {}: 길이 {:.1f}mm {}".format(n, length, "정상" if good else "불량"))
                if not good:
                    # 뒤 끝이 S1을 지난 지금, 가운데는 S1에서 length/2 앞에 있다
                    d = c["x_push"] - c["x_s1"] - length / 2
                    wait_ms = int(d / sp * 1000) - c["push_ms"]
                    due.append((time.ticks_add(time.ticks_ms(), wait_ms), n))
                s1_t = None
        now = time.ticks_ms()
        for t, k in list(due):
            if time.ticks_diff(now, t) >= 0:
                due.remove((t, k))
                print("  부품 {} 배출 {}".format(k, "" if pusher.fire() else "(팔이 바쁨)"))
        pusher.update()
        b = button.value()
        if b == 0 and last_btn == 1:
            run = not run
            belt.run(sp) if run else belt.stop()
            print("벨트", "시작" if run else "정지")
        last_btn = b
        time.sleep_ms(20)
finally:
    belt.kill()
