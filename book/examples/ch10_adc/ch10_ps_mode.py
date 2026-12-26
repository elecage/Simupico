# ch10_ps_mode.py — 전원 레귤레이터 모드(PS 핀)에 따른 ADC 잡음 비교
from machine import ADC, Pin

POT_PIN = 26
PS_PIN = "WL_GPIO1"       # 전원 레귤레이터 PS 핀 (무선 칩 GPIO1)
N = 500

pot = ADC(Pin(POT_PIN))
ps = Pin(PS_PIN, Pin.OUT, value=0)    # 0: PFM(절전) 모드, 1: PWM 모드


def spread():
    vals = [pot.read_u16() >> 4 for _ in range(N)]
    mean = sum(vals) / N
    sd = (sum((v - mean) ** 2 for v in vals) / N) ** 0.5
    return max(vals) - min(vals), sd


try:
    for mode in (0, 1, 0, 1):
        ps.value(mode)
        width, sd = spread()
        name = "PFM(절전)" if mode == 0 else "PWM"
        print(f"PS={mode} {name:8s}  폭 {width:3d}  표준편차 {sd:4.2f}")
finally:
    ps.value(0)                           # 기본값(절전 모드)으로 되돌림
