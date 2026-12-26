# ch24_connect.py — 시간 제한과 실패 원인이 있는 접속
import wifi
from secrets import SSID, PASSWORD

try:
    wlan = wifi.connect(SSID, PASSWORD, timeout_ms=15_000, hostname="pico-lab")
except wifi.WifiError as e:
    print("접속 실패:", e)
else:
    print("IP 주소:", wifi.ip(wlan))
    print("신호 세기:", wlan.status("rssi"), "dBm")
    mac = wlan.config("mac")
    print("MAC 주소:", ":".join("{:02x}".format(b) for b in mac))
