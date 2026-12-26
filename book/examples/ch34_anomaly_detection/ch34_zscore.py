# ch34_zscore.py — 정상 진동으로 기준(평균, 표준편차)을 학습하고, 속도와 브래킷 풀림에 따른 이상 점수를 본다
from machine import Pin, I2C
from array import array
import time
from mpu6050 import MPU6050
from motor import Motor
from vibration import Vibration, N, NAMES, features
from anomaly import ZScore

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
SPEEDS = (0.5, 0.7, 0.9)
MODE = "one"            # "one": 0.5에서만 학습, "all": 모든 속도를 기준 하나로, "speed": 속도마다 기준
LEARN, TEST = 30, 15    # 속도마다 학습할 창, 시험할 창
THRESHOLD = 4.0         # |z|가 이보다 크면 이상
SETTLE_MS = 2000

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4)
vib = Vibration(imu)
m = Motor(PWMA, AIN1, AIN2, STBY)
buf = array("h", bytes(2 * 3 * N))


def window():
    vib.read(buf, N)
    return features(buf, N, vib.lsb)


def run(duty):
    m.speed(duty)
    time.sleep_ms(SETTLE_MS)


base = {}
try:
    for duty in (SPEEDS if MODE != "one" else SPEEDS[:1]):
        run(duty)
        key = duty if MODE == "speed" else 0
        z = base.setdefault(key, ZScore(len(NAMES)))
        for _ in range(LEARN):
            z.add(window())
        print("기준 학습: 듀티 {:.1f}, 창 {}개".format(duty, z.n))
    for state in ("정상", "풀림"):
        if state == "풀림":
            m.speed(0)
            input("모터가 멈추면 브래킷 나사를 반 바퀴씩 풀고 Enter: ")
        for duty in SPEEDS:
            run(duty)
            z = base[duty if MODE == "speed" else 0]
            scores = [z.score(window()) for _ in range(TEST)]
            over = sum(1 for s in scores if s > THRESHOLD)
            print("{}  듀티 {:.1f}: 점수 중앙값 {:6.1f}, 이상 판정 {:2d}/{}".format(
                state, duty, sorted(scores)[TEST // 2], over, TEST))
finally:
    m.deinit()
