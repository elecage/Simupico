# ch30_stream_wifi.py — 케이블 없이 Wi-Fi(UDP)로 100Hz 데이터를 PC에 계속 보낸다
# PC에서 먼저 python collect_udp.py <라벨> <초> 를 실행해 둔다
from machine import Pin, I2C
import socket
import struct
import time
import wifi
from mpu6050 import MPU6050
from sampler import Sampler
from settings import load_secrets

PC_IP, PORT = "192.168.0.10", 5005          # PC의 주소 (ipconfig로 확인)
RATE, BLOCK = 100, 10                       # 0.1초(10개)마다 패킷 하나

sec = load_secrets()
wlan = wifi.connect(sec["ssid"], sec["password"])
addr = socket.getaddrinfo(PC_IP, PORT)[0][-1]
sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
led = Pin(15, Pin.OUT)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
s = Sampler(imu.read_raw, channels=6, n=BLOCK, rate=RATE)

seq = 0
head = struct.pack("<4sHH", b"IMU6", int(imu.a_lsb), int(imu.g_lsb * 10))
print("보내는 중: {} → {}:{}".format(wifi.ip(wlan), PC_IP, PORT))
s.start()
try:
    while True:
        buf = s.get()
        if buf is None:
            time.sleep_ms(5)
            continue
        # [머리 8바이트][번호 2바이트][원시 값 10개 x 6채널 x 2바이트]
        sock.sendto(head + struct.pack("<H", seq) + bytes(buf), addr)
        seq = (seq + 1) & 0xFFFF
        led.value(seq & 8)                  # 0.8초마다 깜빡여 보내는 중임을 알린다
finally:
    s.stop()
    led.off()
