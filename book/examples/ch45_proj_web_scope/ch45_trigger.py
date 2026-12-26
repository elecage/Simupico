# ch45_trigger.py — 느린 신호에서 트리거 위치가 흔들리는가 (45.3절)
# 배선: 그림 45-2의 1kΩ, 100nF를 10kΩ, 1µF로 바꾼다 (시상수 10ms)
# 1kHz, 듀티 50% PWM이 1.65V 근처의 작은 삼각파(약 80mV)가 된다. 기울기가 작아 잡음이 트리거를 흔든다
from machine import Pin, PWM
import array
import time
from scope.adcdma import AdcDma
from scope import trigger

HYST = 0                        # 0: 기본 예제(단순 비교). 0.02: 개선 예제(이력 폭 20mV)
N, RATE, LEVEL = 2000, 500_000, 1.65
K = 4095 / 3.3

pwm = PWM(Pin(15), freq=1000, duty_u16=32768)
time.sleep_ms(100)                              # RC(10ms)가 1.65V 근처에 자리 잡기를 기다린다
a = AdcDma(26)
buf = array.array("H", bytes(4 * N))
wrong = 0
for k in range(20):
    a.start(buf, RATE)
    while a.busy():
        pass
    a.stop()
    start, found = trigger.window(buf, N, LEVEL * K, HYST * K, "rise", 0.25)
    p = start + N // 4                          # 트리거 지점
    slope = buf[p + 100] - buf[p - 100] if found else 0
    if found and slope < 0:
        wrong += 1                              # 상승 트리거인데 내려가는 곳에서 잡혔다
    print("{:2d}: 트리거 {}, 위치 {}, 앞뒤 0.4ms 차이 {:+d}".format(k, found, p, slope))
print("내려가는 곳에서 잡힌 횟수: {}/20".format(wrong))
