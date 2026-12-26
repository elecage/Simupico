# ch16_ds18b20.py — DS18B20 온도를 1초마다 읽는다
from machine import Pin
import onewire
import ds18x20
import time

OW_PIN = 8

ds = ds18x20.DS18X20(onewire.OneWire(Pin(OW_PIN)))
roms = ds.scan()
print("DS18B20", len(roms), "개")

while True:
    ds.convert_temp()                   # 버스의 모든 센서가 동시에 변환을 시작한다
    time.sleep_ms(750)                  # 12비트 변환의 최대 시간
    for rom in roms:
        print(rom.hex(), f"{ds.read_temp(rom):7.4f} °C")
    time.sleep_ms(250)
