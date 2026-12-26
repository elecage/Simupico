# ch14_big_number.py — 큰 숫자와 막대로 가변저항 값을 표시한다
from machine import I2C, Pin, ADC
import framebuf
import time
import ssd1306
import chipsensor

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
pot = ADC(26)

_tmp = framebuf.FrameBuffer(bytearray(8), 8, 8, framebuf.MONO_HLSB)


def big_text(fb, s, x, y, scale):
    """8×8 글자를 scale배로 키워 그린다."""
    for ch in s:
        _tmp.fill(0)
        _tmp.text(ch, 0, 0, 1)                  # 글자 하나를 8×8 버퍼에 그리고
        for py in range(8):
            for px in range(8):
                if _tmp.pixel(px, py):           # 켜진 점마다
                    fb.rect(x + px * scale, y + py * scale, scale, scale, 1, True)
        x += 8 * scale


def bar(fb, x, y, w, h, ratio):
    """테두리 안을 ratio(0.0~1.0)만큼 채운 막대"""
    fb.rect(x, y, w, h, 1)
    fb.rect(x + 2, y + 2, int((w - 4) * ratio), h - 4, 1, True)


while True:
    percent = pot.read_u16() * 100 // 65535
    oled.fill(0)
    oled.text("POT", 0, 0)
    big_text(oled, f"{percent:3d}", 24, 4, 3)    # 3배 크기: 24×24 화소 글자
    oled.text("%", 100, 20)
    bar(oled, 0, 34, 128, 12, percent / 100)
    oled.text(f"CHIP {chipsensor.read_temp():.1f} C", 0, 54)
    oled.show()
    time.sleep_ms(100)
