# ch39_scope_pwm.py — 오실로스코프 연습용 신호: GP15에 1kHz, 듀티비 25%의 PWM. 버튼을 누를 때마다 듀티비가 바뀐다
from machine import Pin, PWM
import time

SCOPE_PIN = 15                  # 프로브를 댈 핀 (5장의 LED를 꽂아 두어도 된다)
BUTTON_PIN = 17
FREQ = 1000
DUTIES = (25, 50, 75)           # %

pwm = PWM(Pin(SCOPE_PIN), freq=FREQ, duty_u16=0)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
i = 0
try:
    while True:
        pwm.duty_u16(DUTIES[i] * 65535 // 100)
        print("{}Hz, 듀티비 {}%: HIGH {}µs, 주기 {}µs".format(
            FREQ, DUTIES[i], 1_000_000 * DUTIES[i] // 100 // FREQ, 1_000_000 // FREQ))
        while btn.value() == 1:         # 버튼을 누를 때까지
            time.sleep_ms(20)
        while btn.value() == 0:         # 손을 뗄 때까지
            time.sleep_ms(20)
        i = (i + 1) % len(DUTIES)
finally:
    pwm.deinit()
