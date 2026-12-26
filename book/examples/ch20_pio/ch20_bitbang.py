# ch20_bitbang.py — 파이썬으로 핀을 0.5ms마다 바꿀 때 간격이 얼마나 흔들리는지 잰다
from machine import Pin
import time
import gc

LED_PIN = 15
HALF_US = 500                       # 0.5ms마다 반전 → 1kHz 사각파
N = 2000                            # 반전 횟수

led = Pin(LED_PIN, Pin.OUT)
stamps = [0] * N                    # 측정 중에 메모리를 새로 잡지 않게 미리 만든다


def run(busy):
    t_next = time.ticks_add(time.ticks_us(), HALF_US)
    for i in range(N):
        while time.ticks_diff(t_next, time.ticks_us()) > 0:
            pass                                    # 다음 반전 시각까지 기다린다
        led.toggle()
        stamps[i] = time.ticks_us()                 # 실제로 반전한 시각
        t_next = time.ticks_add(t_next, HALF_US)
        if busy and i % 200 == 0:
            s = "count={}".format(i)                # 다른 일: 문자열 만들기
            gc.collect()                            # 다른 일: 메모리 정리


def report(title):
    d = [time.ticks_diff(stamps[i + 1], stamps[i]) for i in range(N - 1)]
    print("{}: 최소 {}µs, 평균 {:.1f}µs, 최대 {}µs".format(
        title, min(d), sum(d) / len(d), max(d)))


run(False)
report("반전만 할 때")
run(True)
report("다른 일을 함께 할 때")
led.value(0)
