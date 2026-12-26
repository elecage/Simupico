# ch16_aht20_steps.py — 데이터시트의 순서대로 AHT20에 명령을 보내고 바이트를 직접 해석한다
from machine import I2C, Pin
import time

ADDR = 0x38

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
print("I2C 장치:", [hex(a) for a in i2c.scan()])

# 1. 상태 바이트 읽기 (명령 0x71)
i2c.writeto(ADDR, b"\x71")
status = i2c.readfrom(ADDR, 1)[0]
print(f"상태 0x{status:02X}  보정 완료(0x18): {status & 0x18 == 0x18}")

# 2. 측정 시작 (명령 0xAC, 인자 0x33 0x00) 후 80ms 기다리기
i2c.writeto(ADDR, b"\xAC\x33\x00")
time.sleep_ms(80)

# 3. 7바이트 읽기: 상태, 습도 20비트, 온도 20비트, CRC
d = i2c.readfrom(ADDR, 7)
print("받은 바이트:", d.hex(" "))
print("측정 중(7번 비트):", bool(d[0] & 0x80))

raw_rh = (d[1] << 12) | (d[2] << 4) | (d[3] >> 4)
raw_t = ((d[3] & 0x0F) << 16) | (d[4] << 8) | d[5]
print(f"습도 원래 값 {raw_rh} → {raw_rh * 100 / 2**20:.2f} %")
print(f"온도 원래 값 {raw_t} → {raw_t * 200 / 2**20 - 50:.2f} °C")
