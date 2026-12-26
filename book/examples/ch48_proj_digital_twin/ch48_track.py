# ch48_track.py — 개선: 벨트 위치로 부품을 추적하고 배출한다 (48.4절). 네트워크 없이 사건을 출력한다
# 시각 대신 '벨트가 간 거리'로 부품의 자리를 셈하므로, 벨트가 서거나 속도가 바뀌어도 맞는다.
# 버튼(GP16)으로 벨트를 세웠다 다시 돌려 ch48_reject_time.py와 비교하라.
import time
from machine import Pin
from line.config import DEFAULTS
from settings import Settings                   # 28장: /settings.json에 고친 값(mm_per_count 등)을 쓴다
from line.belt import Belt
from line.sensors import Sensors
from line.tracker import Tracker
from line.pusher import Pusher
from servo import Servo, load_cal

BELT = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9, "enc_a": 18, "enc_b": 19}
c = Settings("/settings.json", DEFAULTS).data
belt = Belt(c, **BELT)
sensors = Sensors((2, 3, 4))
tracker = Tracker(c)
pusher = Pusher(Servo(15, *load_cal("pusher")), c, rest=c["push_rest"], out=c["push_out"])
button = Pin(16, Pin.IN, Pin.PULL_UP)
run = True
last_btn = 1
belt.start()
belt.run(c["speed"])
try:
    while True:
        belt.feed()
        for t_us, k, blocked in sensors.poll():
            p = belt.pos_at(t_us)               # 에지가 난 순간의 벨트 위치
            if p is None:
                p = belt.pos_mm()
            for ev in tracker.edge(k, blocked, p):
                print(ev)
        p = belt.pos_mm()
        for item in tracker.due(p, belt.speed_mm_s()):
            print({"ev": "push", "id": item, "ok": pusher.fire()})
        for item in tracker.take_missed():
            print({"ev": "push_missed", "id": item})
        pusher.update()
        for ev in tracker.expire(p):
            print(ev)
        b = button.value()
        if b == 0 and last_btn == 1:
            run = not run
            belt.run(c["speed"]) if run else belt.stop()
            print("벨트", "시작" if run else "정지", tracker.count)
        last_btn = b
        belt.rebase()
        time.sleep_ms(20)
finally:
    belt.kill()
