# ch15_temp_comp.py — 20°C로 계산한 거리와 실제 기온으로 보정한 거리를 비교한다
from machine import I2C, Pin
import time
from ultrasonic import HCSR04, us_to_cm, sound_speed
import chipsensor

TRIG_PIN = 3
ECHO_PIN = 2

sensor = HCSR04(TRIG_PIN, ECHO_PIN)


def find_thermometer():
    """DS3231(12장)이 연결되어 있으면 그 온도를, 없으면 RP2350 칩 온도를 쓴다."""
    i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
    if 0x68 in i2c.scan():
        from ds3231 import DS3231
        return "DS3231", DS3231(i2c).temperature
    return "RP2350 칩 온도", chipsensor.read_temp


name, read_temp = find_thermometer()
print("기온:", name)

while True:
    t = sensor.pulse_us()
    if t < 0:
        print("측정 실패:", t)
    else:
        temp = read_temp()
        print(f"기온 {temp:5.1f}°C  음속 {sound_speed(temp):5.1f} m/s   "
              f"20°C 기준 {us_to_cm(t, 20):6.1f} cm   보정 {us_to_cm(t, temp):6.1f} cm")
    time.sleep_ms(500)
