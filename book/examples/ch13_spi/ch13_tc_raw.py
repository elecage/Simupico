# ch13_tc_raw.py — MAX31855에서 32비트를 읽고 비트를 직접 나눠 본다
from machine import SPI, Pin
import time

SCK, MOSI, MISO, CS = 6, 7, 4, 5        # SPI0. MOSI는 연결하지 않지만 SPI0이 GP7을 차지한다

cs = Pin(CS, Pin.OUT, value=1)
spi = SPI(0, baudrate=1_000_000, polarity=0, phase=0, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
buf = bytearray(4)

for _ in range(5):
    cs(0)
    spi.readinto(buf)                  # 0x00을 4번 보내면서 4바이트를 받는다
    cs(1)
    v = buf[0] << 24 | buf[1] << 16 | buf[2] << 8 | buf[3]
    print("받은 값:", buf.hex(" "), " 2진수:", "{:032b}".format(v))

    tc = v >> 18                       # D31~D18: 써모커플 14비트
    if tc & 0x2000:
        tc -= 0x4000
    cj = (v >> 4) & 0xFFF              # D15~D4: 냉접점 12비트
    if cj & 0x800:
        cj -= 0x1000
    print(f"  써모커플 {tc * 0.25:7.2f} °C   냉접점 {cj * 0.0625:7.4f} °C")
    print(f"  고장 D16={v >> 16 & 1}  SCV={v >> 2 & 1} SCG={v >> 1 & 1} OC={v & 1}")
    time.sleep_ms(500)
