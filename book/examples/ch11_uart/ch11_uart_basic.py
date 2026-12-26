# ch11_uart_basic.py — UART0과 UART1을 교차 연결해 데이터 주고받기
from machine import UART, Pin
import time

BAUD = 115200
U0_TX, U0_RX = 0, 1        # 물리 핀 1, 2
U1_TX, U1_RX = 4, 5        # 물리 핀 6, 7   (점퍼선: GP0 → GP5, GP4 → GP1)

uart0 = UART(0, baudrate=BAUD, tx=Pin(U0_TX), rx=Pin(U0_RX))
uart1 = UART(1, baudrate=BAUD, tx=Pin(U1_TX), rx=Pin(U1_RX))
print(uart0)

# UART1 → UART0
n = uart1.write(b"Hello Pico")
time.sleep_ms(10)                       # 10바이트를 보내는 데 약 0.9ms 걸림
print("UART1이 보낸 바이트 수:", n)
print("UART0에 도착한 바이트 수:", uart0.any())
print("UART0이 읽은 데이터:", uart0.read())

# UART0 → UART1 (문자열은 bytes로 바꿔 보냄)
uart0.write("온도 27.5\n".encode())
time.sleep_ms(10)
data = uart1.read()
print("UART1이 읽은 데이터:", data)
print("문자열로 바꾼 결과:", data.decode().strip())

print("읽을 데이터가 없을 때:", uart0.read())
