# ch17_continuous.py — 연속 회전 서보(FS90R)의 정지 펄스를 찾고 속도를 바꾼다
from machine import Pin, ADC
import time
from servo import Servo
from filters import read_average

SERVO_PIN = 4
POT_PIN = 26
STOP_US = 1500           # 정지 펄스. 서보마다 몇십 µs씩 다르므로 아래 1단계로 찾는다
SPAN_US = 800            # 정지 펄스에서 최대 속도까지의 차이 (FS90R: 700~2300µs)

sv = Servo(SERVO_PIN, STOP_US - SPAN_US, STOP_US + SPAN_US)
pot = ADC(Pin(POT_PIN))


def speed(percent):
    """-100~100%. 음수는 시계 방향, 양수는 반시계 방향 (FS90R 기준)."""
    percent = min(max(percent, -100), 100)
    sv.write_us(STOP_US + SPAN_US * percent / 100)


try:
    # 1단계: 가변저항으로 1400~1600µs를 오가며 바퀴가 멈추는 펄스를 찾는다
    print("1단계: 서보가 멈추는 위치로 가변저항을 맞추세요 (10초)")
    end = time.ticks_add(time.ticks_ms(), 10_000)
    while time.ticks_diff(end, time.ticks_ms()) > 0:
        us = 1400 + 200 * read_average(pot, 16) / 65535
        sv.write_us(us)
        print("펄스 %.0f µs" % us)
        time.sleep_ms(300)
    # 2단계: 정해진 속도 순서로 돌린다
    for p in (0, 30, 100, 0, -30, -100, 0):
        speed(p)
        print("속도", p, "%")
        time.sleep(2)
finally:
    sv.relax()
