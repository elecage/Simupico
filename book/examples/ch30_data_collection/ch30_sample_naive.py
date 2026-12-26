# ch30_sample_naive.py — sleep_ms(10)으로 100Hz를 흉내 내면 실제 간격은 얼마인가
from machine import Pin, I2C
import array
import time
from mpu6050 import MPU6050

N = 500
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
data = array.array("h", bytes(2 * 6 * N))
gaps = array.array("i", bytes(4 * N))

t_prev = time.ticks_us()
t0 = t_prev
for k in range(N):
    imu.read_raw(data, k * 6)
    print(data[k * 6], data[k * 6 + 1], data[k * 6 + 2])    # 읽은 값을 바로 출력한다
    time.sleep_ms(10)
    now = time.ticks_us()
    gaps[k] = time.ticks_diff(now, t_prev)
    t_prev = now

total = time.ticks_diff(t_prev, t0)
print("== {}개, {:.2f}초 → 실제 {:.1f}Hz".format(N, total / 1e6, N * 1e6 / total))
print("간격: 평균 {:.2f}ms, 최소 {:.2f}ms, 최대 {:.2f}ms".format(
    total / N / 1000, min(gaps) / 1000, max(gaps) / 1000))
