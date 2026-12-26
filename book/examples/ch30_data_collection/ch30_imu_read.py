# ch30_imu_read.py — MPU6050의 가속도(g)와 각속도(°/s)를 0.2초마다 출력한다
from machine import Pin, I2C
import time
from mpu6050 import MPU6050

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)      # 12장과 같은 I2C0 배선
print("I2C 장치:", [hex(a) for a in i2c.scan()])
imu = MPU6050(i2c)
print("칩 온도: {:.1f}°C".format(imu.temperature()))

while True:
    ax, ay, az, gx, gy, gz = imu.read()
    print("가속도 {:6.2f} {:6.2f} {:6.2f} g | 자이로 {:7.1f} {:7.1f} {:7.1f} °/s".format(
        ax, ay, az, gx, gy, gz))
    time.sleep(0.2)
