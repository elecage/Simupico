# ch16_ds18b20_resolution.py — 분해능을 바꿔 가며 실제 변환 시간을 잰다
from machine import Pin
import onewire
import ds18x20
import time

OW_PIN = 8
CONFIG = ((9, 0x1F), (10, 0x3F), (11, 0x5F), (12, 0x7F))   # (분해능, 설정 레지스터 값)

ow = onewire.OneWire(Pin(OW_PIN))
ds = ds18x20.DS18X20(ow)
rom = ds.scan()[0]

for bits, cfg in CONFIG:
    ds.write_scratch(rom, bytes([0x4B, 0x46, cfg]))  # TH, TL(경보 온도, 기본값), 설정
    start = time.ticks_ms()
    ds.convert_temp()
    while ow.readbit() == 0:                        # 변환 중에는 0, 끝나면 1을 보낸다
        pass
    spent = time.ticks_diff(time.ticks_ms(), start)
    print(f"{bits:2d}비트: 변환 {spent:4d} ms  온도 {ds.read_temp(rom):8.4f} °C")
