# ch39_i2c_basic.py — AHT20(16장)의 온습도를 2초마다 읽는다
from machine import Pin, I2C
import time
from thsensor import AHT20

SDA_PIN, SCL_PIN = 20, 21

i2c = I2C(0, sda=Pin(SDA_PIN), scl=Pin(SCL_PIN), freq=400_000)
sensor = AHT20(i2c)
while True:
    t, rh = sensor.measure()
    print("{:.1f}°C {:.1f}%".format(t, rh))
    time.sleep(2)
