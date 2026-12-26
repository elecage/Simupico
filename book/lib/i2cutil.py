# i2cutil.py — 보드의 /lib 폴더에 저장
"""I2C 선 상태 점검과 버스 멈춤 복구 (12.2절, 12.10절).

I2C 객체를 만들기 전에 쓴다. 이 함수들은 SCL·SDA 핀을 잠시 일반 GPIO로 바꾸므로,
호출한 뒤에는 I2C(번호, scl=..., sda=..., freq=...)로 I2C를 다시 만든다.
"""
from machine import Pin
import time

OK = "정상"
NO_PULLUP = "외부 풀업 없음"
STUCK_LOW = "LOW에 붙어 있음"


def line_state(pin_no):
    """I2C 선 하나의 상태를 OK, NO_PULLUP, STUCK_LOW 중 하나로 돌려준다."""
    # 1) 내부 풀업을 켜고 읽는다. 그래도 0이면 무언가가 선을 LOW로 붙잡고 있다
    p = Pin(pin_no, Pin.IN, Pin.PULL_UP)
    time.sleep_us(50)
    if p.value() == 0:
        return STUCK_LOW
    # 2) 선을 잠깐 0으로 내렸다가 놓는다. 내부 풀업은 끈다
    p.init(Pin.OUT, value=0)
    time.sleep_us(10)
    p.init(Pin.IN, pull=None)
    time.sleep_us(20)
    # 외부 풀업이 있으면 바로 1로 돌아오고, 없으면 0에 머문다
    return OK if p.value() == 1 else NO_PULLUP


def check_lines(scl, sda):
    """(SCL 상태, SDA 상태)를 돌려준다. SCL을 먼저 검사한다."""
    return line_state(scl), line_state(sda)


def recover(scl, sda):
    """SDA를 붙잡고 있는 장치를 풀어 준다.

    클럭을 하나 보낼 때마다 SCL이 HIGH인 동안 SDA를 놓아 STOP 조건을 시도한다.
    장치가 SDA를 놓았으면 그 순간 STOP이 만들어져 버스가 풀린다.
    풀렸으면 보낸 클럭 수(1~9)를, 9번 보내도 풀리지 않으면 -1을 돌려준다.
    """
    c = Pin(scl, Pin.OPEN_DRAIN, value=1)
    d = Pin(sda, Pin.OPEN_DRAIN, value=1)
    time.sleep_us(5)
    for clocks in range(1, 10):
        c.value(0)                 # SCL LOW
        d.value(0)                 # SDA도 LOW로 (STOP을 만들 준비)
        time.sleep_us(5)
        c.value(1)                 # SCL HIGH
        time.sleep_us(5)
        d.value(1)                 # SCL이 HIGH인 동안 SDA를 놓는다
        time.sleep_us(5)
        if d.value() == 1:         # 장치도 SDA를 놓았다 → 방금 STOP이 만들어짐
            return clocks
    return -1
