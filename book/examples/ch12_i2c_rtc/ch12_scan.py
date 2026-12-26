# ch12_scan.py — I2C 버스에 연결된 장치의 주소를 찾는다
from machine import I2C, Pin

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
print(i2c)

found = i2c.scan()
print("찾은 주소:", found)
for addr in found:
    print(f"  0x{addr:02X}")
