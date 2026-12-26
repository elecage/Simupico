# ch14_show_time.py — I2C 클럭에 따른 show() 시간을 잰다
from machine import I2C, Pin
import time
import ssd1306

for freq in (100_000, 400_000, 1_000_000):
    i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=freq)
    oled = ssd1306.SSD1306_I2C(128, 64, i2c)
    oled.fill(0)
    oled.text(f"{freq // 1000} kHz", 0, 0)
    t0 = time.ticks_us()
    for _ in range(10):
        oled.show()
    ms = time.ticks_diff(time.ticks_us(), t0) / 10 / 1000
    print(f"{freq // 1000:5d}kHz  show() {ms:5.1f}ms")
I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)    # 원래 클럭으로
