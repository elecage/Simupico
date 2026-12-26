# ch24_scan.py — 주변 Wi-Fi 공유기를 찾아 신호 세기 순으로 보여 준다
import network

SECURITY = {0: "개방", 1: "WEP", 2: "WPA", 4: "WPA2", 6: "WPA/WPA2"}

network.country("KR")               # 국가 코드는 active(True)보다 먼저
wlan = network.WLAN(network.WLAN.IF_STA)
wlan.active(True)

nets = wlan.scan()                  # (ssid, bssid, 채널, RSSI, 보안, 발견 횟수)
nets.sort(key=lambda n: n[3], reverse=True)
print("{:<24} {:>4} {:>6}  {}".format("SSID", "채널", "RSSI", "보안"))
for ssid, bssid, ch, rssi, sec, _ in nets:
    name = ssid.decode() or "(숨김)"
    print("{:<24} {:>4} {:>4}dBm  {}".format(name[:24], ch, rssi, SECURITY.get(sec, sec)))
print("{}개".format(len(nets)))
