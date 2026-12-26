# ch15_first.py — 트리거 펄스를 보내고 에코 펄스 폭으로 거리를 잰다
from machine import Pin, time_pulse_us
import time

TRIG_PIN = 3
ECHO_PIN = 2
TIMEOUT_US = 30_000                 # 30ms를 넘으면 포기

trig = Pin(TRIG_PIN, Pin.OUT, value=0)
echo = Pin(ECHO_PIN, Pin.IN)

while True:
    trig.value(1)                   # 10µs 트리거 펄스
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, TIMEOUT_US)      # 에코가 HIGH인 시간 (µs)
    if t < 0:
        print("측정 실패:", t)
    else:
        print(f"에코 {t:5d} µs   거리 {t / 58:6.1f} cm")
    time.sleep_ms(200)
