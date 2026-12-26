# ch33_emg_stream.py — 배터리로 동작하며 근전도 3채널(1kHz)을 Wi-Fi(UDP)로 PC에 보낸다
# 전극을 붙인 동안에는 USB 케이블을 연결하지 않는다. main.py로 저장하고 보조배터리로 켠다
from machine import ADC, Pin
import micropython
import socket
import struct
import time
import wifi
from sampler import Sampler
from settings import load_secrets

micropython.alloc_emergency_exception_buf(100)
PC_IP, PORT = "192.168.0.10", 5006          # PC의 주소 (ipconfig로 확인)
RATE, N = 1000, 100                         # 0.1초(100개 × 3채널)마다 패킷 하나
a0, a1, a2 = ADC(26), ADC(27), ADC(28)


def read3(buf, k):
    buf[k] = a0.read_u16() >> 4
    buf[k + 1] = a1.read_u16() >> 4
    buf[k + 2] = a2.read_u16() >> 4


led = Pin("LED", Pin.OUT)
sec = load_secrets()
wifi.connect(sec["ssid"], sec["password"])
addr = socket.getaddrinfo(PC_IP, PORT)[0][-1]
sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
s = Sampler(read3, channels=3, n=N, rate=RATE, hard=True)
seq = 0
s.start()
while True:
    buf = s.get()
    if buf is None:
        time.sleep_ms(2)
        continue
    # [머리 4바이트 "EMG3"][번호 2바이트][12비트 값 100개 × 3채널 × 2바이트]
    sock.sendto(b"EMG3" + struct.pack("<H", seq) + bytes(buf), addr)
    seq = (seq + 1) & 0xFFFF
    led.value(seq & 4)                      # 0.4초마다 깜빡여 보내는 중임을 알린다
