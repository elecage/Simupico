# ch16_ds18b20_scratch.py — 스크래치패드 9바이트를 읽고 온도를 직접 계산한다
from machine import Pin
import onewire
import ds18x20
import time

OW_PIN = 8

ds = ds18x20.DS18X20(onewire.OneWire(Pin(OW_PIN)))
rom = ds.scan()[0]

print("변환 전:", ds.read_scratch(rom).hex(" "))    # 전원을 켠 직후의 값
ds.convert_temp()
time.sleep_ms(750)
sp = ds.read_scratch(rom)                           # CRC가 틀리면 예외
print("변환 후:", sp.hex(" "))

raw = sp[1] << 8 | sp[0]                            # 16비트 2의 보수
if raw & 0x8000:
    raw -= 0x10000
bits = 9 + (sp[4] >> 5 & 0x03)                      # 설정 레지스터의 R1, R0
print(f"원래 값 {raw} → {raw / 16} °C, 분해능 {bits}비트")
