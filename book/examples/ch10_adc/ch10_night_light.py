# ch10_night_light.py — 어두워지면 켜지는 야간등: 히스테리시스 적용
from machine import ADC, Pin
import time

LDR_PIN = 27
LED_PIN = 15
VREF = 3.3
ON_BELOW = 0.8        # 이 전압보다 낮으면(어두우면) 켬
OFF_ABOVE = 1.2       # 이 전압보다 높으면(밝으면) 끔
SAMPLES = 16

ldr = ADC(Pin(LDR_PIN))
led = Pin(LED_PIN, Pin.OUT, value=0)
is_on = False


def read_volt():
    total = 0
    for _ in range(SAMPLES):
        total += ldr.read_u16()
    return total / SAMPLES * VREF / 65535


try:
    while True:
        v = read_volt()
        if not is_on and v < ON_BELOW:
            is_on = True
            print(f"{v:4.2f} V  어두움 → 켬")
        elif is_on and v > OFF_ABOVE:
            is_on = False
            print(f"{v:4.2f} V  밝음 → 끔")
        led.value(is_on)
        time.sleep_ms(200)
finally:
    led.off()
