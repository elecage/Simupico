# ch30_capture_usb.py — 보드에 main.py로 저장. PC(collect.py)의 명령을 받아 2초씩 기록해 보낸다
# Thonny를 닫은 뒤 PC에서 python collect.py COM5 처럼 실행한다
from machine import Pin, I2C
import sys
import time
from mpu6050 import MPU6050
from sampler import Sampler

RATE, WINDOW = 100, 200                     # 100Hz로 2초
led = Pin(15, Pin.OUT)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=WINDOW, rate=RATE)


def capture():
    for _ in range(3):                      # 준비 신호: 짧게 세 번 깜빡인다
        led.on()
        time.sleep_ms(100)
        led.off()
        time.sleep_ms(200)
    led.on()                                # 켜져 있는 동안 기록한다
    s.gap_max = 0
    s.start()
    buf = None
    while buf is None:
        time.sleep_ms(10)
        buf = s.get()
    s.stop()
    led.off()
    print("BEGIN,{},{},{},{}".format(WINDOW, RATE, imu.a_lsb, imu.g_lsb))
    for k in range(0, WINDOW * 6, 6):       # 기록이 끝난 뒤에 보낸다 (보내는 동안 기록하지 않는다)
        print("{},{},{},{},{},{}".format(buf[k], buf[k + 1], buf[k + 2],
                                         buf[k + 3], buf[k + 4], buf[k + 5]))
    print("END,{}".format(s.gap_max))       # 가장 긴 샘플 간격(µs)도 알려 준다


while True:
    cmd = sys.stdin.readline().strip()      # PC가 보낸 한 줄을 기다린다
    if cmd == "p":
        print("READY,MPU6050,{}Hz,{}".format(RATE, WINDOW))
    elif cmd == "c":
        capture()
