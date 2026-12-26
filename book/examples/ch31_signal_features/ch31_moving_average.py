# ch31_moving_average.py — 최근 n개의 평균(이동 평균)으로 잡음을 줄인다
from machine import Pin, I2C
import time
from mpu6050 import MPU6050

N = 10                                      # 최근 10개(0.1초)의 평균
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
hist = [0.0] * N
k = 0
while True:
    az = imu.read()[2]
    hist[k % N] = az
    k += 1
    if k % 10 == 0:
        print("원신호 {:6.3f}g   이동 평균 {:6.3f}g".format(az, sum(hist) / N))
    time.sleep_ms(10)
