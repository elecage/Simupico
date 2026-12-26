# ch16_neopixel_basic.py — WS2812B LED 8개에 빨강, 초록, 파랑을 차례로 켠다
from machine import Pin
from neopixel import NeoPixel
import time

NP_PIN = 22
N = 8

np = NeoPixel(Pin(NP_PIN), N)

try:
    for color in [(32, 0, 0), (0, 32, 0), (0, 0, 32)]:   # 최대 255의 1/8 밝기
        for i in range(N):
            np[i] = color               # 버퍼에 색을 넣기만 한다
            np.write()                  # write()를 불러야 LED에 전달된다
            time.sleep_ms(100)
    print("버퍼:", np.buf.hex(" "))      # LED 하나에 3바이트, 초록·빨강·파랑 순서
    time.sleep(1)
finally:
    np.fill((0, 0, 0))
    np.write()
