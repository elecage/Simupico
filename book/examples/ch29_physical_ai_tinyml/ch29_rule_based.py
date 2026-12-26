# ch29_rule_based.py — 사람이 정한 규칙(if 문)으로 상태를 판단한다
# 가변저항 두 개를 온도 센서(GP26)와 습도 센서(GP27) 대신 쓴다
from machine import ADC
import time

temp_pot = ADC(26)
humi_pot = ADC(27)


def read():
    t = temp_pot.read_u16() * 40 / 65535        # 0~40°C로 본다
    h = humi_pot.read_u16() * 100 / 65535       # 0~100%로 본다
    return t, h


def judge(t, h):
    if t < 18:
        return "추움"
    if t > 27:
        return "더움" if h < 60 else "무더움"
    if h > 70:
        return "눅눅함"
    if h < 30:
        return "건조함"
    return "쾌적"


while True:
    t, h = read()
    print("{:4.1f}°C {:3.0f}% → {}".format(t, h, judge(t, h)))
    time.sleep(0.5)
