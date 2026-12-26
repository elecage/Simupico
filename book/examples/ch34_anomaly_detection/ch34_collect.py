# ch34_collect.py — 속도마다 진동 특징을 모아 /vib_<세션>_<라벨>.csv로 저장한다
from machine import Pin, I2C
from array import array
import time
from mpu6050 import MPU6050
from motor import Motor
from vibration import Vibration, N, NAMES, features

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
SESSION = "s1"          # 날을 바꾸거나 장치를 다시 조립하면 s2, s3, ...
LABEL = "normal"        # "normal", 시험용 이상은 "imbalance", "loose"
SPEEDS = (0.5, 0.7, 0.9)
WINDOWS = 60            # 속도마다 모을 창 수
SETTLE_MS = 2000

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4)
vib = Vibration(imu)
m = Motor(PWMA, AIN1, AIN2, STBY)
buf = array("h", bytes(2 * 3 * N))
path = "/vib_{}_{}.csv".format(SESSION, LABEL)

try:
    with open(path, "w") as f:
        f.write(",".join(["session", "label", "duty"] + NAMES) + "\n")
        for duty in SPEEDS:
            m.speed(duty)
            time.sleep_ms(SETTLE_MS)        # 속도가 바뀌는 동안의 창은 모으지 않는다
            for i in range(WINDOWS):
                vib.read(buf, N)
                feat = features(buf, N, vib.lsb)
                f.write("{},{},{}".format(SESSION, LABEL, duty))
                f.write("".join(",{:.5g}".format(v) for v in feat) + "\n")
            print("듀티 {:.1f}: 창 {}개".format(duty, WINDOWS))
finally:
    m.deinit()
print("저장:", path)
