# ch10_calibrate.py — 2점 보정: 멀티미터로 잰 두 전압으로 이득과 오프셋 구하기
from machine import ADC, Pin
import time
from filters import read_average

ADC_PIN = 26
VREF = 3.3

adc = ADC(Pin(ADC_PIN))


def adc_volt():
    return read_average(adc, 256) * VREF / 65535


print("가변저항을 0.3V 근처로 맞추세요.")
input("  맞췄으면 Enter")
r1 = adc_volt()
t1 = float(input(f"  ADC {r1:.3f} V — 멀티미터 값(V) 입력: "))
print("가변저항을 3.0V 근처로 맞추세요.")
input("  맞췄으면 Enter")
r2 = adc_volt()
t2 = float(input(f"  ADC {r2:.3f} V — 멀티미터 값(V) 입력: "))

gain = (t2 - t1) / (r2 - r1)
print(f"보정 계수: GAIN = {gain:.4f}, 기준점 = ({r1:.4f}, {t1:.4f})")
print("가변저항을 돌려 보세요.  보정 전 → 보정 후")

while True:
    v = adc_volt()
    corrected = t1 + (v - r1) * gain
    print(f"{v:5.3f} V  →  {corrected:5.3f} V")
    time.sleep_ms(500)
