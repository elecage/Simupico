# ch10_filters.py — 원래 값, 평균, 이동 평균, 중앙값 필터 비교 (Thonny 플로터)
from machine import ADC, Pin
import time
from filters import read_average, MovingAverage, Median

POT_PIN = 26
SPIKE_EVERY = 25          # 25번에 한 번 일부러 튀는 값을 넣는다 (실험용)

pot = ADC(Pin(POT_PIN))
ma = MovingAverage(8)                 # 최근 8개의 평균
med = Median(5)                       # 최근 5개의 중앙값
n = 0

while True:
    raw = pot.read_u16() >> 4             # 12비트 값
    n += 1
    if n % SPIKE_EVERY == 0:
        raw = 4095                        # 인위적인 스파이크
    avg = read_average(pot, 16) >> 4      # 16번 읽어 평균 (스파이크 없음)
    print(f"raw:{raw} avg:{avg} ma:{ma.update(raw):.0f} med:{med.update(raw)}")
    time.sleep_ms(50)
