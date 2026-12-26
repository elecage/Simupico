# ch10_battery.py — 분압 회로로 배터리 전압 측정과 저전압 경고
from machine import ADC, Pin
import time

BAT_PIN = 28              # 분압 회로 가운데 (물리 핀 34)
LED_PIN = 15
VREF = 3.3
R_TOP = 100_000           # 배터리(+) 쪽 저항
R_BOTTOM = 100_000        # GND 쪽 저항
RATIO = (R_TOP + R_BOTTOM) / R_BOTTOM     # 분압비 2.0
LOW_V = 3.6               # 이보다 낮아지면 경고 (AA 건전지 3개 기준)
OK_V = 3.8                # 이보다 높아지면 경고 해제
SAMPLES = 32

adc = ADC(Pin(BAT_PIN))
led = Pin(LED_PIN, Pin.OUT, value=0)
low = False


def battery_volt():
    total = 0
    for _ in range(SAMPLES):
        total += adc.read_u16()
    pin_v = total / SAMPLES * VREF / 65535
    return pin_v * RATIO                 # 핀 전압 → 배터리 전압


try:
    while True:
        vbat = battery_volt()
        if not low and vbat < LOW_V:
            low = True
        elif low and vbat > OK_V:
            low = False
        led.value(low)
        print(f"배터리 {vbat:4.2f} V", "← 교체 필요" if low else "")
        time.sleep(2)
finally:
    led.off()
