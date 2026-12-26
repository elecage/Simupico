# ch24_ap.py — 피코가 공유기(AP)가 되어 스마트폰을 직접 받는다
import network
import socket
import time

AP_SSID = "PICO-LAB"
AP_PASSWORD = "pico12345"          # 8자 이상

network.country("KR")
ap = network.WLAN(network.WLAN.IF_AP)
ap.config(ssid=AP_SSID, key=AP_PASSWORD)
ap.active(True)
while not ap.active():
    time.sleep_ms(100)
print("AP 시작:", AP_SSID, ap.ipconfig("addr4"))

# 스마트폰 브라우저에서 http://192.168.4.1 을 열면 보이는 아주 작은 웹 페이지 (25장에서 자세히)
s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)
s.bind(("0.0.0.0", 80))
s.listen(2)
s.settimeout(1)                     # 1초마다 접속한 기기 수를 확인한다
html = "HTTP/1.0 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n<h1>피코 AP</h1><p>접속 성공</p>"
try:
    while True:
        try:
            cl, addr = s.accept()
        except OSError:
            print("접속한 기기:", len(ap.status("stations")))
            continue
        cl.recv(512)                # 요청은 읽고 버린다
        cl.send(html.encode())
        cl.close()
        print("페이지 보냄:", addr[0])
finally:
    s.close()
    ap.active(False)
