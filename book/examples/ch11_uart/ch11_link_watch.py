# ch11_link_watch.py — 통신 끊김 감지: 정해진 시간 동안 프레임이 없으면 '끊김'으로 판단
from machine import UART, Pin
import time
import frame

BAUD = 115200
U0_TX, U0_RX = 0, 1
U1_TX, U1_RX = 4, 5        # 점퍼선: GP0 → GP5, GP4 → GP1
CMD_ALIVE = 0x10
SEND_MS = 200              # 보내는 쪽은 0.2초마다 프레임을 보냄
LINK_TIMEOUT_MS = 1000     # 1초 동안 프레임이 없으면 끊김
ON_MS, OFF_MS = 3000, 2500 # 3초 보내고 2.5초 쉼 (케이블이 빠졌다 다시 꽂히는 상황)

uart0 = UART(0, baudrate=BAUD, tx=Pin(U0_TX), rx=Pin(U0_RX))
uart1 = UART(1, baudrate=BAUD, tx=Pin(U1_TX), rx=Pin(U1_RX))
parser = frame.Parser()

t0 = time.ticks_ms()
last_send = t0
last_rx = t0
link_up = False

print("수신 대기")
while True:
    now = time.ticks_ms()

    # 보내는 쪽 흉내: ON_MS 동안만 보낸다
    sending = time.ticks_diff(now, t0) % (ON_MS + OFF_MS) < ON_MS
    if sending and time.ticks_diff(now, last_send) >= SEND_MS:
        last_send = now
        uart1.write(frame.build(CMD_ALIVE))

    # 받는 쪽
    n = uart0.any()
    if n:
        for b in uart0.read(n):
            if parser.feed(b):
                last_rx = now
                if not link_up:
                    link_up = True
                    print(f"{time.ticks_diff(now, t0):6d} ms  연결됨")

    if link_up and time.ticks_diff(now, last_rx) > LINK_TIMEOUT_MS:
        link_up = False
        print(f"{time.ticks_diff(now, t0):6d} ms  연결 끊김 → 안전 동작 실행 (예: 모터 정지)")

    time.sleep_ms(5)
