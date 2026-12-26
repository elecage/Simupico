# ch16_dht22_fast.py — 0.5초마다 읽으면 어떻게 되는지, measure()가 얼마나 걸리는지 확인한다
from machine import Pin
import dht
import time

DHT_PIN = 0

sensor = dht.DHT22(Pin(DHT_PIN))

for i in range(20):
    start = time.ticks_ms()
    try:
        sensor.measure()
        result = f"온도 {sensor.temperature():5.1f}  습도 {sensor.humidity():5.1f}"
    except Exception as e:
        result = f"오류: {e!r}"
    spent = time.ticks_diff(time.ticks_ms(), start)
    print(f"{i:2d}  {spent:3d} ms  {result}")
    time.sleep_ms(500)
