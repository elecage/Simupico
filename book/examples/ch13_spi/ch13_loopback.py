# ch13_loopback.py — MOSI와 MISO를 이어 보낸 데이터가 돌아오는지 확인한다
from machine import SPI, Pin

SCK, MOSI, MISO = 10, 11, 12

spi = SPI(1, baudrate=1_000_000, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
print(spi)

tx = b"Hello SPI"
rx = bytearray(len(tx))                 # 받은 데이터를 담을 버퍼 (같은 길이)
spi.write_readinto(tx, rx)
print("보냄:", tx)
print("받음:", bytes(rx))
print("일치" if rx == tx else "불일치")

print("read(4, 0xA5):", spi.read(4, 0xA5))
