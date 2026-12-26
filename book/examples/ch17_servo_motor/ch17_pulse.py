# ch17_pulse.py — 50Hz PWM으로 펄스 폭 1.5ms(90°), 0.6ms(0°), 2.4ms(180°)를 차례로 보낸다
from machine import Pin, PWM
import time

SERVO_PIN = 4

pwm = PWM(Pin(SERVO_PIN), freq=50, duty_ns=0)    # 주기 20ms, 처음에는 펄스 없음

try:
    for us in (1500, 600, 1500, 2400, 1500):
        pwm.duty_ns(us * 1000)                   # 펄스 폭을 ns로 지정
        print(f"펄스 {us} µs  (듀티비 {us / 20000 * 100:.1f}%)")
        time.sleep(1)
finally:
    pwm.duty_ns(0)                               # 펄스를 멈춘다
    pwm.deinit()
