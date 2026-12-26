# ch12_rtc_raw.py — DS3231의 시각 레지스터 7개를 읽어 그대로 보여 준다
from machine import I2C, Pin

ADDR = 0x68
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)

raw = i2c.readfrom_mem(ADDR, 0x00, 7)       # 레지스터 0x00부터 7바이트
print("레지스터:", " ".join(f"{b:02X}" for b in raw))

sec = (raw[0] >> 4) * 10 + (raw[0] & 0x0F)
minute = (raw[1] >> 4) * 10 + (raw[1] & 0x0F)
hour = ((raw[2] >> 4) & 0x03) * 10 + (raw[2] & 0x0F)    # 24시간제 기준
day = (raw[4] >> 4) * 10 + (raw[4] & 0x0F)
month = ((raw[5] >> 4) & 0x01) * 10 + (raw[5] & 0x0F)
year = 2000 + (raw[6] >> 4) * 10 + (raw[6] & 0x0F)
print(f"{year}-{month:02d}-{day:02d} {hour:02d}:{minute:02d}:{sec:02d}")
