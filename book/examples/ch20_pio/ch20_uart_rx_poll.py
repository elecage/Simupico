# ch20_uart_rx_poll.py — PIO 수신 FIFO를 반복문에서 가끔 읽으면 바이트를 잃는다
from machine import UART, Pin
import rp2
import time
import pio_uart

BAUD = 115_200
PIO_RX_PIN = 3                      # GP4 → 점퍼선 → GP3
UART1_TX_PIN, UART1_RX_PIN = 4, 5

uart = UART(1, baudrate=BAUD, tx=Pin(UART1_TX_PIN), rx=Pin(UART1_RX_PIN))
rx_pin = Pin(PIO_RX_PIN, Pin.IN, Pin.PULL_UP)
sm = rp2.StateMachine(1, pio_uart._rx, freq=16 * BAUD, in_base=rx_pin, jmp_pin=rx_pin)
sm.active(1)

msg = b"0123456789ABCDEFGHIJKLMNOPQRSTUVWXYZ0123"     # 40바이트
try:
    for wait_ms in (0, 20):
        uart.write(msg)
        got = bytearray()
        t0 = time.ticks_ms()
        while time.ticks_diff(time.ticks_ms(), t0) < 300:
            while sm.rx_fifo():
                v = sm.get(None, 23)
                got.append(v >> 1 if v != pio_uart.ERR else ord("?"))
            time.sleep_ms(wait_ms)                  # 반복문이 다른 일을 하는 시간
        print("반복문 지연 {}ms: {}바이트 {}".format(wait_ms, len(got), bytes(got)))
        time.sleep_ms(100)
finally:
    sm.active(0)
