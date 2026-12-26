# ch20_uart_tx.py — PIO로 만든 UART 송신(GP2)을 하드웨어 UART1(GP5)로 받아 확인한다
from machine import UART, Pin
import time
from pio_uart import PioUartTx

BAUD = 115_200
PIO_TX_PIN = 2                      # GP2 → 점퍼선 → GP5
UART1_TX_PIN, UART1_RX_PIN = 4, 5

uart = UART(1, baudrate=BAUD, tx=Pin(UART1_TX_PIN), rx=Pin(UART1_RX_PIN))
ptx = PioUartTx(0, PIO_TX_PIN, BAUD)

try:
    for i in range(3):
        msg = "PIO UART {}\n".format(i)
        ptx.write(msg.encode())
        time.sleep_ms(50)                       # 다 도착할 때까지 기다린다
        print("UART1이 받은 것:", uart.read())
finally:
    ptx.deinit()
