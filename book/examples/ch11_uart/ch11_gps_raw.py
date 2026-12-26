# ch11_gps_raw.py — GPS 모듈의 NMEA 문장을 readline()으로 읽어 그대로 출력 (기본 예제)
from machine import UART, Pin
import time

GPS_BAUD = 9600            # NEO-6M의 기본 보율
TX_PIN, RX_PIN = 0, 1      # GP0 → GPS RX, GP1 ← GPS TX

gps = UART(0, baudrate=GPS_BAUD, tx=Pin(TX_PIN), rx=Pin(RX_PIN))

while True:
    line = gps.readline()
    if line:
        print(line)
    time.sleep_ms(100)     # 다른 일을 하는 시간이라고 가정
