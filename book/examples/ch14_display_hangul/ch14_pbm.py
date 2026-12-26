# ch14_pbm.py — PBM(P4) 그림 파일을 읽어 표시한다
from machine import I2C, Pin
import framebuf
import ssd1306


def load_pbm(path):
    """P4 형식 PBM 파일 → (FrameBuffer, 폭, 높이)"""
    with open(path, "rb") as f:
        if f.readline().strip() != b"P4":
            raise ValueError("P4 형식이 아님")
        line = f.readline()
        while line.startswith(b"#"):              # 주석 줄 건너뛰기
            line = f.readline()
        w, h = map(int, line.split())
        data = bytearray(f.read())            # 나머지가 MONO_HLSB 비트맵
    return framebuf.FrameBuffer(data, w, h, framebuf.MONO_HLSB), w, h


i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
img, w, h = load_pbm("/images/logo.pbm")
oled.fill(0)
oled.blit(img, (128 - w) // 2, (64 - h) // 2)     # 가운데에 표시
oled.show()
