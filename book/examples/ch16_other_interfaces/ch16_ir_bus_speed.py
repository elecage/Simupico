# ch16_ir_bus_speed.py — I2C 클럭에 따라 OLED 화면 한 장을 보내는 시간이 어떻게 바뀌는지 잰다
from machine import I2C, Pin
import time
import ssd1306

for freq in (400_000, 100_000):
    i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=freq)
    oled = ssd1306.SSD1306_I2C(128, 64, i2c)
    oled.fill(0)
    oled.text(f"{freq // 1000} kHz", 0, 0)
    start = time.ticks_us()
    oled.show()                                    # 1024바이트 전송
    spent = time.ticks_diff(time.ticks_us(), start)
    print(f"{freq // 1000:3d} kHz: show() {spent / 1000:5.1f} ms")
