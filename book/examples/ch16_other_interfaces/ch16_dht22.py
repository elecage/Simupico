# ch16_dht22.py — DHT22의 온도와 습도를 2초마다 읽는다
from machine import Pin
import dht
import time

DHT_PIN = 0

sensor = dht.DHT22(Pin(DHT_PIN))

while True:
    sensor.measure()
    print(f"온도 {sensor.temperature():5.1f} °C   습도 {sensor.humidity():5.1f} %")
    time.sleep(2)
