# ch16_ir_steps.py — MLX90614의 레지스터를 직접 읽고 PEC와 온도를 계산한다
from machine import I2C, Pin
from mlx90614 import pec

ADDR = 0x5A

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=100_000)    # SMBus 최대 100kHz
print("I2C 장치:", [hex(a) for a in i2c.scan()])

for reg, name in ((0x06, "주변(센서) 온도"), (0x07, "물체 온도")):
    d = i2c.readfrom_mem(ADDR, reg, 3)                   # LSB, MSB, PEC
    raw = d[1] << 8 | d[0]
    calc = pec(bytes((ADDR << 1, reg, ADDR << 1 | 1, d[0], d[1])))
    print(f"0x{reg:02X} {name}: 받은 바이트 {d.hex(' ')}")
    print(f"     원래 값 0x{raw:04X} = {raw} → {raw * 0.02:.2f} K = {raw * 0.02 - 273.15:.2f} °C")
    print(f"     PEC 받은 값 0x{d[2]:02X}, 계산한 값 0x{calc:02X}, 오류 플래그 {raw >> 15}")
