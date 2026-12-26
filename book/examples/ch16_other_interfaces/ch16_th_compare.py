# ch16_th_compare.py — 연결된 온도 센서를 모두 찾아 같은 시각의 값을 비교한다
from machine import I2C, Pin
import time
import onewire
import ds18x20
import dht
from thsensor import AHT20, SHT31

OW_PIN = 8
DHT_PIN = 0

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
found = i2c.scan()
sensors = []                        # (이름, 읽기 함수) — 읽기 함수는 (온도, 습도 또는 None)을 돌려준다

if AHT20.ADDR in found:
    aht = AHT20(i2c)
    sensors.append(("AHT20", aht.measure))
if SHT31.ADDR in found:
    sht = SHT31(i2c)
    sensors.append(("SHT31", sht.measure))

ds = ds18x20.DS18X20(onewire.OneWire(Pin(OW_PIN)))
roms = ds.scan()
if roms:
    def read_ds():
        ds.convert_temp()
        time.sleep_ms(750)
        return ds.read_temp(roms[0]), None
    sensors.append(("DS18B20", read_ds))

dsens = dht.DHT22(Pin(DHT_PIN))
try:
    dsens.measure()
    def read_dht():
        dsens.measure()
        return dsens.temperature(), dsens.humidity()
    sensors.append(("DHT22", read_dht))
except Exception:
    pass

print("찾은 센서:", ", ".join(name for name, _ in sensors))
while True:
    parts = []
    for name, read in sensors:
        try:
            t, h = read()
            parts.append(f"{name} {t:5.2f}°C" + ("" if h is None else f" {h:4.1f}%"))
        except Exception as e:
            parts.append(f"{name} 실패")
    print(" | ".join(parts))
    time.sleep(3)
