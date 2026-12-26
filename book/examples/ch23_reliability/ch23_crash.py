# ch23_crash.py — 처리하지 않은 예외 하나가 장치 전체를 멈춘다
import time
import random


def read_sensor():
    """가끔 실패하는 I2C 센서를 흉내 낸다 (12장의 OSError: [Errno 5] EIO)."""
    if random.random() < 0.05:
        raise OSError(5)
    return 20 + random.random() * 5


n = 0
while True:
    t = read_sensor()
    n += 1
    print(n, "온도 {:.1f}".format(t))
    time.sleep_ms(200)
