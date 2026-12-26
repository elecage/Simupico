# ch10_pot_raw.py — 가변저항 전압을 ADC로 읽기
from machine import ADC, Pin
import time

POT_PIN = 26          # 가변저항 가운데 단자 (물리 핀 31)
VREF = 3.3            # 기준 전압 (V)

pot = ADC(Pin(POT_PIN))

while True:
    raw16 = pot.read_u16()           # 0~65535
    raw12 = raw16 >> 4                # 실제 12비트 변환값 0~4095
    volt = raw16 * VREF / 65535
    pct = raw16 * 100 // 65535
    print(f"read_u16 {raw16:5d}  12비트 {raw12:4d}  {volt:4.2f} V  {pct:3d} %")
    time.sleep_ms(200)
