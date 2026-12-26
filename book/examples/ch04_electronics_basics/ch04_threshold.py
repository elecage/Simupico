# ch04_threshold.py — 같은 전압을 ADC와 디지털 입력으로 함께 읽는다
from machine import Pin, ADC
import time

ADC_PIN = 26        # 가변저항 가운데 단자
DIGITAL_PIN = 16    # 같은 단자에 연결

adc = ADC(Pin(ADC_PIN))
din = Pin(DIGITAL_PIN, Pin.IN)    # 풀업·풀다운 없음

while True:
    voltage = adc.read_u16() * 3.3 / 65535
    print(f"전압 {voltage:4.2f} V   디지털 {din.value()}")
    time.sleep_ms(200)
