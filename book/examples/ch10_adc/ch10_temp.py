# ch10_temp.py — 내부 온도 센서: 한 번 측정과 평균 측정 비교
from machine import ADC
import time

VREF = 3.3
SAMPLES = 64

sensor = ADC(ADC.CORE_TEMP)          # 온도 센서 채널 (4번)


def to_celsius(raw16):
    v = raw16 * VREF / 65535
    return 27 - (v - 0.706) / 0.001721


while True:
    single = to_celsius(sensor.read_u16())
    total = 0
    for _ in range(SAMPLES):
        total += sensor.read_u16()
    avg = to_celsius(total / SAMPLES)
    print(f"1회 {single:5.1f} °C   {SAMPLES}회 평균 {avg:5.1f} °C")
    time.sleep(1)
