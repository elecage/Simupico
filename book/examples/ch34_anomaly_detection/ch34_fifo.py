# ch34_fifo.py — MPU6050의 FIFO로 가속도 3축을 1kHz로 모으고, 걸린 시간과 중복을 확인한다
from machine import Pin, I2C
from array import array
import time
from mpu6050 import MPU6050
from vibration import Vibration, N

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4)
vib = Vibration(imu)
buf = array("h", bytes(2 * 3 * N))

for i in range(5):
    t0 = time.ticks_ms()
    vib.read(buf, N)                        # N개가 쌓일 때까지 기다리며 꺼낸다
    dt = time.ticks_diff(time.ticks_ms(), t0)
    dup = 0
    for k in range(3, 3 * N, 3):
        if buf[k] == buf[k - 3] and buf[k + 1] == buf[k - 2] and buf[k + 2] == buf[k - 1]:
            dup += 1
    print("창 {}: {}개를 {}ms에 모음, 같은 값 중복 {}개".format(i, N, dt, dup))
