# motor.py — 보드의 /lib 폴더에 저장
"""TB6612FNG 모터 드라이버로 DC 모터 하나를 제어한다 (18.4~18.5절).

speed(): -1.0 ~ +1.0. 부호는 방향, 크기는 PWM 듀티비.
"""
from machine import Pin, PWM


class Motor:
    def __init__(self, pwm_pin, in1_pin, in2_pin, stby_pin=None, freq=20_000, min_duty=0.0):
        self.in1 = Pin(in1_pin, Pin.OUT, value=0)
        self.in2 = Pin(in2_pin, Pin.OUT, value=0)
        self.pwm = PWM(Pin(pwm_pin), freq=freq, duty_u16=0)
        self.stby = Pin(stby_pin, Pin.OUT, value=1) if stby_pin is not None else None
        self.min_duty = min_duty          # 데드 존 보정: 0이 아닌 명령의 최소 듀티비 (18.5절)
        self.value = 0.0                  # 마지막 명령

    def speed(self, value):
        """value: -1.0(역방향 최대) ~ 0 ~ +1.0(정방향 최대). 0이면 브레이크."""
        value = max(-1.0, min(1.0, value))
        self.value = value
        if value == 0:
            self.brake()
            return
        mag = abs(value)
        duty = self.min_duty + (1 - self.min_duty) * mag      # 0~1을 min_duty~1로
        if value > 0:
            self.in1.value(1)
            self.in2.value(0)
        else:
            self.in1.value(0)
            self.in2.value(1)
        self.pwm.duty_u16(int(duty * 65535))

    def brake(self):
        """쇼트 브레이크: 두 출력을 GND에 묶어 빨리 멈춘다."""
        self.in1.value(1)
        self.in2.value(1)
        self.pwm.duty_u16(65535)
        self.value = 0.0

    def coast(self):
        """코스팅: 출력을 끊어 관성으로 천천히 멈춘다."""
        self.in1.value(0)
        self.in2.value(0)
        self.pwm.duty_u16(0)
        self.value = 0.0

    def standby(self, on=True):
        """STBY를 LOW로 하면 드라이버 전체가 꺼진다."""
        if self.stby is not None:
            self.stby.value(0 if on else 1)

    def deinit(self):
        self.coast()
        self.pwm.deinit()
        self.standby(True)
