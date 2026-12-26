# ch12_i2c_check.py — 선 상태를 먼저 확인하고, 찾은 장치의 이름까지 보여 준다
from machine import I2C, Pin
import i2cutil

SCL, SDA = 21, 20

KNOWN = {                       # 이 책에서 쓰는 I2C 장치의 기본 주소
    0x23: "BH1750 조도 센서",
    0x38: "AHT20 온습도 센서",
    0x3C: "SSD1306 OLED",
    0x44: "SHT31 온습도 센서",
    0x48: "ADS1115 ADC",
    0x57: "AT24C32 EEPROM (DS3231 모듈)",
    0x68: "DS3231 RTC",
}

scl_state, sda_state = i2cutil.check_lines(SCL, SDA)
print(f"SCL(GP{SCL}): {scl_state}")
print(f"SDA(GP{SDA}): {sda_state}")
if scl_state != i2cutil.OK or sda_state != i2cutil.OK:
    print("선 상태가 비정상이므로 스캔하지 않습니다. 배선과 풀업 저항을 확인하세요.")
    raise SystemExit

i2c = I2C(0, scl=Pin(SCL), sda=Pin(SDA), freq=400_000)
found = i2c.scan()
if not found:
    print("응답한 장치가 없습니다. SDA와 SCL이 바뀌지 않았는지, 전원이 들어가는지 확인하세요.")
for addr in found:
    print(f"0x{addr:02X}  {KNOWN.get(addr, '알 수 없는 장치')}")
