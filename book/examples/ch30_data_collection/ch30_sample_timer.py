# ch30_sample_timer.py — 하드웨어 타이머로 정확히 100Hz마다 읽고, 2초(200개)씩 모은다
from machine import Pin, I2C
import time
from mpu6050 import MPU6050
from sampler import Sampler

RATE, WINDOW = 100, 200
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=WINDOW, rate=RATE)

s.start()
t0 = time.ticks_ms()
for w in range(5):
    buf = None
    while buf is None:
        buf = s.get()                       # 버퍼 하나가 다 찰 때까지 기다린다
        time.sleep_ms(5)
    t = time.ticks_diff(time.ticks_ms(), t0)
    ax_max = max(abs(buf[k]) for k in range(0, len(buf), 6)) / imu.a_lsb
    print("창 {}: {}ms에 도착, x축 가속도 최대 {:.2f}g".format(w, t, ax_max))
s.stop()
print("타이머 간격: 최소 {:.2f}ms, 최대 {:.2f}ms, 놓친 창 {}개".format(
    s.gap_min / 1000, s.gap_max / 1000, s.overruns))
