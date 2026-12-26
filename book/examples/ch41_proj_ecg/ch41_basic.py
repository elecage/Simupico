# ch41_basic.py — 심전도 모듈의 출력을 읽어 Thonny 플로터로 본다 (기본 예제)
# 전극을 붙인 동안에는 충전기를 뺀 노트북에만 USB로 연결한다 (41.1절)
from machine import ADC, Pin
import time

ecg = ADC(26)                                   # AD8232 OUTPUT
lo_p = Pin(18, Pin.IN)                          # LO+: 전극이 떨어지면 1
lo_m = Pin(19, Pin.IN)                          # LO-

while True:
    if lo_p.value() or lo_m.value():
        print(0)                                # 전극이 떨어짐
    else:
        print(ecg.read_u16() >> 4)              # 12비트 값 (0~4095)
    time.sleep_ms(4)                            # 1초에 250번 읽으려는 의도
