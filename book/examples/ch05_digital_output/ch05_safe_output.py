# ch05_safe_output.py — 안전한 출력 제어의 기본 구조
from machine import Pin
import time

HEATER_PIN = 16                     # 5.5절 트랜지스터 회로로 실험

heater = Pin(HEATER_PIN, Pin.OUT, value=0)   # 1. 초깃값을 정해서 만든다


def all_outputs_off():
    """위험할 수 있는 출력을 모두 끈다. 출력이 늘면 여기에 추가한다."""
    heater.off()


try:
    while True:
        heater.on()                 # 실제로는 온도에 따라 제어
        time.sleep(2)
        heater.off()
        time.sleep(2)
finally:
    all_outputs_off()               # 2. 어떻게 끝나든 끈다
    print("출력 모두 꺼짐")
