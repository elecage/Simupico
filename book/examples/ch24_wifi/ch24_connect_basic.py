# ch24_connect_basic.py — 가장 단순한 접속: 연결될 때까지 기다린다
import network
import time
from secrets import SSID, PASSWORD

wlan = network.WLAN(network.WLAN.IF_STA)
wlan.active(True)
wlan.connect(SSID, PASSWORD)

while not wlan.isconnected():       # 비밀번호가 틀리면 여기서 영원히 기다린다
    print("접속 중...", wlan.status())
    time.sleep(1)

print("연결됨:", wlan.ipconfig("addr4"))
print("신호 세기:", wlan.status("rssi"), "dBm")
