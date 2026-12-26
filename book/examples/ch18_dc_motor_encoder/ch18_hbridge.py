# ch18_hbridge.py — TB6612FNG의 IN1, IN2, PWM 핀으로 정회전, 브레이크, 역회전, 코스팅을 차례로 만든다
from machine import Pin
import time

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9

pwm = Pin(PWMA, Pin.OUT, value=0)
in1 = Pin(AIN1, Pin.OUT, value=0)
in2 = Pin(AIN2, Pin.OUT, value=0)
stby = Pin(STBY, Pin.OUT, value=1)             # STBY = 1이어야 출력이 켜진다

STEPS = [
    # (이름, IN1, IN2, PWM, 시간)
    ("정회전 (CW)", 1, 0, 1, 2),
    ("브레이크", 1, 1, 1, 1),
    ("역회전 (CCW)", 0, 1, 1, 2),
    ("코스팅 (정지)", 0, 0, 1, 1),
]

try:
    for name, a, b, p, sec in STEPS:
        in1.value(a)
        in2.value(b)
        pwm.value(p)
        print(f"{name:12s} IN1={a} IN2={b} PWM={p}")
        time.sleep(sec)
finally:
    in1.value(0)
    in2.value(0)
    pwm.value(0)
    stby.value(0)                              # 드라이버를 대기 상태로
