# ch30_imu_calib.py — 보드를 책상에 가만히 두고 자이로 영점을 구해 /imu_calib.json에 저장한다
from machine import Pin, I2C
import time
from mpu6050 import MPU6050

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
imu.gyro_bias = [0, 0, 0]

print("보정 전:", ["{:.2f}".format(v) for v in imu.read()[3:]], "°/s")
print("움직이지 마세요. 1초 동안 측정합니다...")
time.sleep(1)
bias = imu.calibrate(n=200)                 # 200번 읽어 평균
print("자이로 영점(원시 값):", bias)
print("보정 후:", ["{:.2f}".format(v) for v in imu.read()[3:]], "°/s")
