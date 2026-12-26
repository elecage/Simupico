# ch20_uart_loopback.py — PIO UART 한 쌍과 하드웨어 UART1이 서로 주고받는다
from machine import UART, Pin
import time
from pio_uart import PioUartTx, PioUartRx

BAUD = 115_200
PIO_TX_PIN, PIO_RX_PIN = 2, 3       # GP2 → GP5, GP4 → GP3
UART1_TX_PIN, UART1_RX_PIN = 4, 5

uart = UART(1, baudrate=BAUD, tx=Pin(UART1_TX_PIN), rx=Pin(UART1_RX_PIN), rxbuf=512)
ptx = PioUartTx(0, PIO_TX_PIN, BAUD)
prx = PioUartRx(1, PIO_RX_PIN, BAUD, bufsize=512)

msg = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"     # 40바이트
ok = 0
try:
    for n in range(20):
        uart.write(msg)                         # 하드웨어 UART1 → PIO 수신
        ptx.write(msg)                          # PIO 송신 → 하드웨어 UART1
        time.sleep_ms(50)                       # 반복문이 다른 일을 하는 시간
        a = prx.read()
        b = uart.read() or b""
        if a == msg and b == msg:
            ok += 1
        else:
            print(n, "PIO 수신", len(a), "UART1 수신", len(b))
    print("20번 중 {}번 일치, 정지 비트 오류 {}, 버퍼 넘침 {}".format(ok, prx.errors, prx.overflows))
finally:
    ptx.deinit()
    prx.deinit()
