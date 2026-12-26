# max31855.py — 보드의 /lib 폴더에 저장
"""써모커플 변환 칩 MAX31855 드라이버 (13.7절).

읽기 전용 SPI 장치. CS를 LOW로 내리고 4바이트(32비트)를 읽는다.
SPI 모드 0, 클럭 5MHz 이하.
"""
from machine import Pin

# (비트, 코드, 뜻) — D0~D2. 하나라도 켜지면 D16도 켜진다
FAULTS = ((0x01, "OC", "단선"), (0x02, "SCG", "GND 단락"), (0x04, "SCV", "VCC 단락"))


def decode(v):
    """32비트 값을 (써모커플 온도, 냉접점 온도, 고장 비트)로 나눈다."""
    tc = v >> 18                    # 14비트, 0.25°C 단위
    if tc & 0x2000:                 # 부호 비트(D31)
        tc -= 0x4000
    cj = (v >> 4) & 0xFFF           # 12비트, 0.0625°C 단위
    if cj & 0x800:                  # 부호 비트(D15)
        cj -= 0x1000
    return tc * 0.25, cj * 0.0625, v & 0x07


def fault_codes(fault):
    """고장 비트를 "OC", "SCG+SCV" 같은 문자열로. 고장이 없으면 빈 문자열."""
    return "+".join(code for bit, code, _ in FAULTS if fault & bit)


class MAX31855:
    def __init__(self, spi, cs, baudrate=1_000_000):
        self.spi = spi
        self.cs = Pin(cs, Pin.OUT, value=1)
        self.baudrate = baudrate
        self.buf = bytearray(4)

    def read_raw(self):
        """32비트 원래 값. 버스를 함께 쓰는 장치가 있어도 되게 클럭과 모드를 다시 정한다."""
        self.spi.init(baudrate=self.baudrate, polarity=0, phase=0)
        self.cs(0)
        try:
            self.spi.readinto(self.buf)
        finally:
            self.cs(1)
        b = self.buf
        return b[0] << 24 | b[1] << 16 | b[2] << 8 | b[3]

    def read_all(self):
        """(써모커플 온도, 냉접점 온도, 고장 비트). 고장이면 써모커플 온도는 의미 없는 값이다."""
        return decode(self.read_raw())

    def read(self):
        """(써모커플 온도, 냉접점 온도)를 °C로 돌려준다. 고장이면 OSError를 낸다."""
        tc, cj, fault = self.read_all()
        if fault:
            names = [f"{name}({code})" for bit, code, name in FAULTS if fault & bit]
            raise OSError("써모커플 " + ", ".join(names))
        return tc, cj
