# ch16_neopixel_rainbow.py — 밝기를 제한하고 감마 보정한 무지개가 돈다
from machine import Pin
import time
from pixels import Pixels, hsv

NP_PIN = 22
N = 8

px = Pixels(Pin(NP_PIN), N, brightness=0.25)     # 최대 밝기의 25%

offset = 0
try:
    while True:
        for i in range(N):
            px[i] = hsv(offset + i * 360 // N)    # LED마다 색상을 45°씩 다르게
        px.show()
        offset = (offset + 5) % 360
        time.sleep_ms(30)
finally:
    px.off()
