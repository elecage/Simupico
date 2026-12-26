# ch19_uln_speed.py — 스텝 사이 시간을 줄여 가며 28BYJ-48이 따라오지 못하는 속도를 찾는다
from machine import Pin
import time
from stepper import HALF_STEP

IN_PINS = (15, 14, 13, 12)
STEPS = 1024                        # 공칭 1/4바퀴

coils = [Pin(p, Pin.OUT, value=0) for p in IN_PINS]

try:
    for us in (3000, 2000, 1500, 1200, 1000, 800, 600):
        input(f"스텝 간격 {us}µs ({1_000_000 // us}스텝/초). 축의 표시를 확인하고 Enter: ")
        for n in range(STEPS):
            for coil, v in zip(coils, HALF_STEP[n % 8]):
                coil.value(v)
            time.sleep_us(us)
        print("  1/4바퀴를 정확히 돌았는지, 떨기만 하는지 확인하세요")
finally:
    for coil in coils:
        coil.value(0)
