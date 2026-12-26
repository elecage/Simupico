# ch12_rtc_set.py — 보드의 시각(Thonny가 PC 시각으로 맞춘 값)을 DS3231에 쓴다
from machine import I2C, Pin, RTC

ADDR = 0x68
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)


def dec2bcd(d):
    return ((d // 10) << 4) | (d % 10)


y, mo, d, w, h, mi, s, _ = RTC().datetime()       # w: 0=월요일 ~ 6=일요일
data = bytes([dec2bcd(s), dec2bcd(mi), dec2bcd(h), w + 1,
              dec2bcd(d), dec2bcd(mo), dec2bcd(y - 2000)])
i2c.writeto_mem(ADDR, 0x00, data)                 # 초~연 7바이트를 한 번에

status = i2c.readfrom_mem(ADDR, 0x0F, 1)[0]
i2c.writeto_mem(ADDR, 0x0F, bytes([status & 0x7F]))   # OSF(비트 7)를 0으로
print("DS3231에 쓴 값:", " ".join(f"{b:02X}" for b in data))
