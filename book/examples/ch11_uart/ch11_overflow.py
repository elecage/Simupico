# ch11_overflow.py — 수신 버퍼 넘침 실험: 읽지 않는 동안 1000바이트가 도착하면?
from machine import UART, Pin
import time

BAUD = 115200
U0_TX, U0_RX = 0, 1
U1_TX, U1_RX = 4, 5        # 점퍼선: GP0 → GP5, GP4 → GP1
COUNT = 1000
BUSY_MS = 500              # 프로그램이 다른 일을 하느라 UART를 읽지 못하는 시간

uart1 = UART(1, baudrate=BAUD, tx=Pin(U1_TX), rx=Pin(U1_RX))
data = bytes(i % 256 for i in range(COUNT))          # 0, 1, ..., 255, 0, 1, ...

for rxbuf in (256, 2048):
    uart0 = UART(0, baudrate=BAUD, tx=Pin(U0_TX), rx=Pin(U0_RX), rxbuf=rxbuf)
    uart0.read()                       # 남은 데이터 비우기
    uart1.write(data)
    uart1.flush()                      # 다 보낼 때까지 기다림 (약 87ms)
    time.sleep_ms(BUSY_MS)
    got = uart0.read() or b""
    print(f"rxbuf={rxbuf:5d}  보냄 {COUNT}바이트  받음 {len(got)}바이트  "
          f"마지막 값 {got[-1] if got else None}")
