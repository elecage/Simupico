# ch12_temperature.py — DS3231의 온도와 RP2350 내부 온도 센서를 비교한다
from machine import I2C, Pin, ADC
import time
from ds3231 import DS3231

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
ds = DS3231(i2c)
chip = ADC(ADC.CORE_TEMP)


def rp2350_temp():
    v = chip.read_u16() * 3.3 / 65535
    return 27 - (v - 0.706) / 0.001721


ds.convert_temperature()                   # 처음 한 번은 바로 변환한다
while ds.converting():
    time.sleep_ms(10)

while True:
    print(f"DS3231 {ds.temperature():6.2f} °C   RP2350 {rp2350_temp():6.2f} °C")
    time.sleep(5)
