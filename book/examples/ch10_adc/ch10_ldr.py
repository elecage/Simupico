# ch10_ldr.py — 조도 센서(CdS) 분압 회로의 전압과 CdS 저항
from machine import ADC, Pin
import time

LDR_PIN = 27          # 분압 회로 가운데 (물리 핀 32)
VREF = 3.3
R_FIXED = 10_000      # GND 쪽 고정 저항 10kΩ

ldr = ADC(Pin(LDR_PIN))

while True:
    v = ldr.read_u16() * VREF / 65535
    if v < 0.01:
        print(f"{v:4.2f} V  CdS 저항: 매우 큼 (아주 어두움)")
    else:
        r = R_FIXED * (VREF - v) / v     # 분압 공식을 CdS 저항에 대해 정리
        print(f"{v:4.2f} V  CdS 저항 약 {r / 1000:7.1f} kΩ")
    time.sleep_ms(500)
