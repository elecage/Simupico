# ch16_ow_scan.py — 1-Wire 버스에 연결된 장치의 ROM 코드를 찾는다
from machine import Pin
import onewire

OW_PIN = 8

ow = onewire.OneWire(Pin(OW_PIN))
print("리셋 응답(프레즌스):", ow.reset())        # 장치가 하나라도 있으면 True

roms = ow.scan()
print("찾은 장치:", len(roms))
for rom in roms:
    family = rom[0]
    crc_ok = ow.crc8(rom) == 0                  # 8바이트 전체의 CRC가 0이면 정상
    print(rom.hex(), " 종류 0x%02X" % family, " CRC", "정상" if crc_ok else "오류")
