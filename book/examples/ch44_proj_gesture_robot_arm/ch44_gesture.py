# ch44_gesture.py — 32장의 제스처 모델로 팔에 명령한다 (원 → 원위치, 상하 → 집기·놓기, 좌우 → 인사)
# 보드의 루트에 32장의 gesture_model.json, gesture_trees.csv가 있어야 한다
from machine import Pin, I2C
import time
import features                                 # 31장
from gesture import Gesture, Smoother           # 32장
from mpu6050 import MPU6050                     # 30장
from sampler import Sampler                     # 30장
from arm.arm import Arm
from arm.actions import steps, NAMES
from arm.config import DEFAULTS

USE_TIMER = False                               # 44.3 개선: True (팔의 움직임을 소프트 타이머로)
RATE, SIZE, HOP = 100, 200, 50
COMMANDS = {"circle": "home", "updown": "grip", "leftright": "wave"}

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
g = Gesture()
sm = Smoother(n=3, threshold=0.8, rest="still")
arm = Arm(DEFAULTS)
arm.start()
if USE_TIMER:
    arm.start_timer()
s = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)
win = features.SlidingWindow(6, SIZE, HOP)

s.start()
while True:
    if not USE_TIMER:
        arm.update()                            # 기본 예제: 반복문에서 직접 부른다
    block = s.get()
    if block is None:
        time.sleep_ms(5)
        continue
    if not win.push(block):
        continue
    t0 = time.ticks_ms()
    label, prob = g.predict(features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb))
    event = sm.update(label, prob)
    if event in COMMANDS:
        act = COMMANDS[event]
        if arm.busy():
            print("→ {} (움직이는 중이라 무시)".format(NAMES[act]))
        else:
            arm.run(steps(act, arm.pos, DEFAULTS["poses"]))
            print("→", NAMES[act])
    print("판단 {}ms · 팔 갱신 간격 최대 {}ms".format(time.ticks_diff(time.ticks_ms(), t0), arm.gap_max))
    arm.gap_max = 0
