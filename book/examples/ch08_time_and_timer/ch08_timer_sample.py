# ch08_timer_sample.py — 타이머로 0.5초마다 칩 온도를 측정한다
from machine import Timer
import time
from chipsensor import read_temp

PERIOD_MS = 500
N = 10

samples = [0.0] * N             # 미리 만든 리스트에 값만 바꿔 넣는다
index = 0
new_data = False


def sample(t):
    global index, new_data
    samples[index] = read_temp()    # 소프트 콜백: 실수 계산 가능
    index = (index + 1) % N
    new_data = True


tim = Timer(mode=Timer.PERIODIC, period=PERIOD_MS, callback=sample)

try:
    while True:
        if new_data and index == 0:  # 10개를 새로 다 모았을 때
            new_data = False
            avg = sum(samples) / N
            print(f"최근 {N}개 평균: {avg:.2f} °C")
        time.sleep_ms(10)
finally:
    tim.deinit()
