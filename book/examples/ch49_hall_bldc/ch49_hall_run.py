# ch49_hall_run.py — 홀 센서로 정류하며 가변저항으로 전압을 바꾸고 회전수를 본다
from machine import Pin, ADC
import time
from bldc import Driver3PWM, HallSensor, HallBLDC, load_cal
from filters import read_average

PWM_PINS = (10, 11, 12)
EN_PIN = 13
HALL_PINS = (18, 19, 20)
POT_PIN = 26
POLE_PAIRS = 4                       # 극 쌍 수 (49.3절에서 확인)
U_MAX = 0.6                          # 가변저항 끝에서의 전압 크기

drv = Driver3PWM(PWM_PINS, EN_PIN)
hall = HallSensor(HALL_PINS)
m = HallBLDC(drv, hall, load_cal(), POLE_PAIRS)
pot = ADC(Pin(POT_PIN))

try:
    m.start()
    while True:
        u = U_MAX * read_average(pot, 8) / 65535
        m.set(u)
        print(f"전압 {u * 100:4.0f}%  {m.rpm():6.0f} rpm  위치 {m.count:6d}  홀 오류 {hall.errors}")
        time.sleep_ms(200)
finally:
    m.stop()
