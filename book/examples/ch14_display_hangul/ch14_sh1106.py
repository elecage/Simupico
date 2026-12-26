# ch14_sh1106.py — 1.3인치 SH1106 OLED
from machine import I2C, Pin
import sh1106

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = sh1106.SH1106_I2C(128, 64, i2c, addr=0x3C)
oled.fill(0)
oled.text("SH1106 1.3inch", 0, 0)
oled.show()
