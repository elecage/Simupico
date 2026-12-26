# ch25_server_basic.py — 가장 단순한 웹 서버: 브라우저에서 LED를 켜고 끈다
from machine import Pin
import socket
import wifi
from secrets import SSID, PASSWORD

LED_PIN = 15
led = Pin(LED_PIN, Pin.OUT)

PAGE = """<!DOCTYPE html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width"><title>피코 LED</title></head>
<body><h1>피코 2 W LED</h1><p>LED: <b>{}</b></p>
<p><a href="/on">켜기</a> · <a href="/off">끄기</a></p></body></html>"""

wlan = wifi.connect(SSID, PASSWORD)
print("브라우저에서 http://{}/ 를 여세요".format(wifi.ip(wlan)))

s = socket.socket()
s.setsockopt(socket.SOL_SOCKET, socket.SO_REUSEADDR, 1)    # 다시 실행할 때 "주소 사용 중" 방지
s.bind(("0.0.0.0", 80))
s.listen(2)
try:
    while True:
        cl, addr = s.accept()               # 브라우저가 접속할 때까지 여기서 멈춘다
        req = cl.recv(1024)                 # 요청을 한 번에 다 받는다고 가정
        line = req.split(b"\r\n")[0]        # 첫 줄: b'GET /on HTTP/1.1'
        print(addr[0], line)
        path = line.split()[1] if len(line.split()) > 1 else b"/"
        if path == b"/on":
            led.on()
        elif path == b"/off":
            led.off()
        body = PAGE.format("켜짐" if led.value() else "꺼짐")
        cl.send(b"HTTP/1.0 200 OK\r\nContent-Type: text/html; charset=utf-8\r\n\r\n")
        cl.send(body.encode())
        cl.close()
finally:
    s.close()
