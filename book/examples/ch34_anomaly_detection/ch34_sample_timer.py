# ch34_sample_timer.py — 타이머로 1ms마다 MPU6050 가속도 레지스터를 읽고, 샘플 간격과 같은 값의 중복을 센다
from machine import Pin, I2C
import time
from mpu6050 import MPU6050
from sampler import Sampler

RATE, N = 1000, 1000                        # 1kHz, 버퍼 하나에 1초
BUFFERS = 5

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c, accel_g=4, dlpf=0)       # ±4g, 가속도 대역폭 260Hz
imu.i2c.writeto_mem(imu.addr, 0x19, b"\x07")   # SMPLRT_DIV = 7: 센서가 1ms마다 값을 새로 쓴다

buf = [0] * 6
t0 = time.ticks_us()
for _ in range(100):
    imu.read_raw(buf)
print("레지스터 한 번 읽기: {}µs".format(time.ticks_diff(time.ticks_us(), t0) // 100))

s = Sampler(imu.read_raw, channels=6, n=N, rate=RATE)
s.start()
dup = total = done = 0
while done < BUFFERS:
    b = s.get()
    if b is None:
        continue
    for k in range(1, N):                   # 바로 앞 샘플과 가속도 3축이 모두 같으면 같은 값을 두 번 읽은 것
        if b[6 * k] == b[6 * k - 6] and b[6 * k + 1] == b[6 * k - 5] and b[6 * k + 2] == b[6 * k - 4]:
            dup += 1
    total += N - 1
    done += 1
s.stop()
print("샘플 간격: 최소 {}µs, 최대 {}µs".format(s.gap_min, s.gap_max))
print("놓친 버퍼: {}개, 같은 값 중복: {}/{} ({:.1f}%)".format(s.overruns, dup, total, 100 * dup / total))
