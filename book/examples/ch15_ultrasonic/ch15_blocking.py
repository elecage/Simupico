# ch15_blocking.py — 측정 한 번에 프로그램이 얼마나 멈추는지 잰다
from machine import Pin, time_pulse_us
import time

TRIG_PIN = 3
ECHO_PIN = 2
TIMEOUT_US = 30_000

trig = Pin(TRIG_PIN, Pin.OUT, value=0)
echo = Pin(ECHO_PIN, Pin.IN)

while True:
    start = time.ticks_us()
    trig.value(1)
    time.sleep_us(10)
    trig.value(0)
    t = time_pulse_us(echo, 1, TIMEOUT_US)
    spent = time.ticks_diff(time.ticks_us(), start)
    print(f"결과 {t:6d}   멈춘 시간 {spent:6d} µs")
    time.sleep_ms(500)
