# ch16_temp_ring.py — DS18B20 온도를 NeoPixel 링의 개수와 색으로 보여 준다
from machine import Pin
import onewire
import ds18x20
import time
from pixels import Pixels, hsv

OW_PIN = 8
NP_PIN = 22
N = 8
T_MIN, T_MAX = 15, 35       # 링 하나가 나타내는 온도 범위

ds = ds18x20.DS18X20(onewire.OneWire(Pin(OW_PIN)))
rom = ds.scan()[0]
px = Pixels(Pin(NP_PIN), N, brightness=0.2)

try:
    while True:
        ds.convert_temp()
        time.sleep_ms(750)
        t = ds.read_temp(rom)
        ratio = min(max((t - T_MIN) / (T_MAX - T_MIN), 0), 1)
        lit = round(ratio * N)                    # 켤 LED 개수
        color = hsv(240 - 240 * ratio)            # 낮으면 파랑(240°), 높으면 빨강(0°)
        for i in range(N):
            px[i] = color if i < lit else (0, 0, 0)
        px.show()
        print(f"{t:5.2f} °C  LED {lit}개")
finally:
    px.off()
