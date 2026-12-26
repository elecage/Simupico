# servo.py — 보드의 /lib 폴더에 저장
"""RC 서보 모터 제어 (17.3절).

Servo    : 펄스 폭(µs)이나 각도로 위치를 정한다. 범위 밖 값은 잘라 낸다.
load_cal : 17.4절에서 잰 펄스 범위와 그 사이의 실제 각도를 읽는다.
"""
from machine import Pin, PWM
import json

CAL_PATH = "/servo_cal.json"


def load_cal(name, default=(600, 2400, 180), path=CAL_PATH):
    """캘리브레이션 파일(17.4절)에서 (min_us, max_us, max_angle)을 읽는다. 없으면 default."""
    try:
        with open(path) as f:
            return tuple(json.load(f)[name])
    except (OSError, KeyError, ValueError):
        return default


class Servo:
    def __init__(self, pin_no, min_us=600, max_us=2400, max_angle=180, freq=50):
        self.min_us = min_us                # 0°일 때의 펄스 폭 (10µs당 약 1°)
        self.max_us = max_us                # max_angle일 때의 펄스 폭
        self.max_angle = max_angle          # min_us~max_us 사이의 실제 회전 각도 (17.4절에서 잰다)
        self.freq = freq
        self.pin_no = pin_no
        self.pwm = None                     # attach() 전에는 펄스를 내지 않는다
        self.us = None                      # 마지막으로 낸 펄스 폭

    def attach(self):
        if self.pwm is None:
            self.pwm = PWM(Pin(self.pin_no), freq=self.freq, duty_ns=0)

    def write_us(self, us):
        """펄스 폭을 µs로 정한다. min_us~max_us 밖은 잘라 낸다."""
        lo, hi = min(self.min_us, self.max_us), max(self.min_us, self.max_us)
        us = min(max(us, lo), hi)
        self.attach()
        self.pwm.duty_ns(int(us * 1000))
        self.us = us

    def angle_to_us(self, deg):
        deg = min(max(deg, 0), self.max_angle)
        return self.min_us + (self.max_us - self.min_us) * deg / self.max_angle

    def angle(self, deg):
        """각도(0~max_angle)로 위치를 정한다."""
        self.write_us(self.angle_to_us(deg))

    def relax(self):
        """펄스를 멈춘다. 아날로그 서보는 힘을 빼고, 손으로 돌릴 수 있게 된다."""
        if self.pwm is not None:
            self.pwm.duty_ns(0)

    def deinit(self):
        if self.pwm is not None:
            self.pwm.deinit()
            self.pwm = None
