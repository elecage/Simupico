# st7789fb.py — 보드의 /lib 폴더에 저장
"""ST7789 240×240 컬러 TFT 드라이버 (14.11절). framebuf로 그리고 show()로 전송한다."""
import framebuf
import struct
import time


def color(r, g, b):
    """빨강·초록·파랑(0~255) → ST7789에 보낼 RGB565 값 (상위 바이트를 먼저 보내도록 바꿈)"""
    c = (r & 0xF8) << 8 | (g & 0xFC) << 3 | b >> 3
    return (c & 0xFF) << 8 | c >> 8


class ST7789(framebuf.FrameBuffer):
    def __init__(self, spi, dc, res, cs=None, width=240, height=240, madctl=0x00):
        self.spi, self.dc, self.res, self.cs = spi, dc, res, cs
        self.width, self.height = width, height
        self.buffer = bytearray(width * height * 2)      # 115,200바이트
        super().__init__(self.buffer, width, height, framebuf.RGB565)
        dc.init(dc.OUT, value=0)
        res.init(res.OUT, value=1)
        if cs:
            cs.init(cs.OUT, value=1)
        res(0); time.sleep_ms(10); res(1); time.sleep_ms(120)   # 하드웨어 리셋
        for cmd, data, wait_ms in (
            (0x01, b"", 150),                  # 소프트웨어 리셋
            (0x11, b"", 120),                  # 절전 모드 끝내기
            (0x3A, b"\x55", 10),               # 화소 형식: 16비트(RGB565)
            (0x36, bytes([madctl]), 0),        # 메모리 읽는 방향, 색 순서
            (0x21, b"", 0),                    # 색 반전 켜기 (IPS 패널)
            (0x13, b"", 10),                   # 일반 표시 모드
            (0x29, b"", 120),                  # 화면 켜기
        ):
            self.write_cmd(cmd, data)
            time.sleep_ms(wait_ms)

    def write_cmd(self, cmd, data=b""):
        if self.cs:
            self.cs(0)
        self.dc(0)                             # DC=0: 명령
        self.spi.write(bytes([cmd]))
        if data:
            self.dc(1)                         # DC=1: 데이터
            self.spi.write(data)
        if self.cs:
            self.cs(1)

    def show(self):
        self.write_cmd(0x2A, struct.pack(">HH", 0, self.width - 1))    # 열 범위
        self.write_cmd(0x2B, struct.pack(">HH", 0, self.height - 1))   # 행 범위
        self.write_cmd(0x2C, self.buffer)                         # 화면 메모리에 쓰기
