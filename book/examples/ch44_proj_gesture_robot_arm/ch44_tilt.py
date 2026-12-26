# ch44_tilt.py — 손의 기울기로 팔의 기저와 어깨를 움직인다 (Thonny 플로터용)
from machine import Pin, I2C
import time
from mpu6050 import MPU6050                     # 30장
from sampler import Sampler                     # 30장
from arm.arm import Arm
from arm.config import DEFAULTS
from arm.tilt import Tilt, accel_angles, to_pose

USE_FILTER = False                              # 44.5 개선 ②: True (상보 필터)
USE_REF = False                                 # 44.5 개선 ①: True (켤 때의 기울기를 0으로)
RATE, BLOCK = 100, 10

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
arm = Arm(DEFAULTS)
arm.start()
arm.start_timer()
base = list(arm.pos)
cfg = DEFAULTS["tilt"]
tilt = Tilt(cfg["alpha"], RATE)
s = Sampler(imu.read_raw, channels=6, n=BLOCK, rate=RATE)
a, g = imu.a_lsb, imu.g_lsb

ref = (0.0, 0.0)
s.start()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(2)
        continue
    for k in range(0, len(block), 6):
        ax, ay, az = block[k] / a, block[k + 1] / a, block[k + 2] / a
        tilt.update(ax, ay, az, block[k + 3] / g, block[k + 4] / g)
    r_acc, p_acc = accel_angles(ax, ay, az)      # 블록의 마지막 샘플
    roll, pitch = (tilt.roll, tilt.pitch) if USE_FILTER else (r_acc, p_acc)
    if USE_REF and ref == (0.0, 0.0):
        ref = (roll, pitch)                     # 처음 블록의 기울기를 기준으로
    roll, pitch = roll - ref[0], pitch - ref[1]
    arm.follow(to_pose(roll, pitch, base, cfg))
    print("가속도:{:.1f} 필터:{:.1f} 기저:{:.1f}".format(r_acc - ref[0], tilt.roll - ref[0], arm.pos[0]))
