# ch50_esc_pwm.py — 서보와 같은 PWM 펄스(1000~2000µs)로 ESC의 스로틀을 정한다 (프로펠러를 떼고 실습)
from machine import Pin, PWM, ADC
import time
from filters import read_average

ESC_PIN = 16
POT_PIN = 26
FREQ = 50                            # 표준 PWM 50Hz (ESC에 따라 수백 Hz까지 받는다)
MIN_US, MAX_US = 1000, 2000          # 스로틀 0%, 100%
LIMIT = 0.3                          # 실습에서 쓸 최대 스로틀

esc = PWM(Pin(ESC_PIN), freq=FREQ, duty_ns=MIN_US * 1000)
pot = ADC(Pin(POT_PIN))


def throttle(t):
    t = min(max(t, 0.0), LIMIT)
    esc.duty_ns(int((MIN_US + (MAX_US - MIN_US) * t) * 1000))


try:
    print("스로틀 0%를 3초 동안 보내 ESC를 무장합니다 (삐 소리 확인)")
    throttle(0)
    time.sleep(3)
    while True:
        t = LIMIT * read_average(pot, 8) / 65535
        throttle(t)
        print(f"스로틀 {t * 100:4.1f}%  펄스 {MIN_US + (MAX_US - MIN_US) * t:6.0f} µs")
        time.sleep_ms(200)
finally:
    throttle(0)
    time.sleep_ms(500)
    esc.deinit()
