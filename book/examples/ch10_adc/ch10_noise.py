# ch10_noise.py — 같은 전압을 200번 읽어 흔들림 확인
from machine import ADC, Pin

POT_PIN = 26
N = 200

pot = ADC(Pin(POT_PIN))

for trial in range(5):
    vals = [pot.read_u16() >> 4 for _ in range(N)]     # 12비트 값 200개
    mean = sum(vals) / N
    sd = (sum((v - mean) ** 2 for v in vals) / N) ** 0.5
    print(f"최소 {min(vals):4d}  최대 {max(vals):4d}  폭 {max(vals) - min(vals):3d}"
          f"  평균 {mean:7.1f}  표준편차 {sd:4.2f}")
