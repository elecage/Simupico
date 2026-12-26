# ch16_ir_basic.py — 적외선으로 물체 온도와 주변 온도를 0.5초마다 읽는다
from machine import I2C, Pin
import time
from mlx90614 import MLX90614

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=100_000)
ir = MLX90614(i2c)

while True:
    try:
        print(f"물체 {ir.object():6.2f} °C   주변 {ir.ambient():6.2f} °C")
    except OSError as e:
        print("읽기 실패:", e)
    time.sleep_ms(500)
