# ch11_baud_mismatch.py — 보내는 쪽과 받는 쪽의 보율이 다를 때
from machine import UART, Pin
import time

RX_BAUD = 115200
U0_TX, U0_RX = 0, 1
U1_TX, U1_RX = 4, 5        # 점퍼선: GP0 → GP5, GP4 → GP1
MESSAGE = b"Hello"

uart0 = UART(0, baudrate=RX_BAUD, tx=Pin(U0_TX), rx=Pin(U0_RX))    # 받는 쪽
uart1 = UART(1, tx=Pin(U1_TX), rx=Pin(U1_RX))                       # 보내는 쪽

for baud in (115200, 57600, 9600):
    uart1.init(baudrate=baud)          # 보내는 쪽 보율만 바꾼다
    time.sleep_ms(10)
    uart0.read()                       # 남아 있던 데이터 비우기
    uart1.write(MESSAGE)
    time.sleep_ms(50)                  # 9600bps로 5바이트 = 약 5.2ms
    print(f"보냄 {baud:6d}bps → 받음 {RX_BAUD}bps: {uart0.read()}")
