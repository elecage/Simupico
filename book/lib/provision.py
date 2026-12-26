# provision.py — 보드의 /lib 폴더에 저장
"""Wi-Fi 설정 모드: 피코가 AP를 열고, 스마트폰 웹 페이지로 SSID와 비밀번호를 입력받는다 (28.2절).

connect_or_setup() : 저장된 정보로 접속한다. 정보가 없거나, 버튼을 누르고 있거나, 접속에 실패하면
                     설정 모드로 들어간다. 설정 모드는 입력을 받으면 저장하고 재시작한다.
setup()            : 설정 모드. 주변 Wi-Fi 검색 → AP 시작 → DNS(캡티브 포털) + 설정 웹 페이지
ap_name(), ap_password() : 보드 고유 번호로 만든 AP 이름과 비밀번호 (기기마다 다르다)
"""
from machine import Pin
import asyncio
import binascii
import hashlib
import machine
import network
import socket
import wifi
from microweb import MicroWeb, parse_query
from safefile import load_json, save_json

SECRETS = "/secrets.json"
AP_IP = "192.168.4.1"
RETRY_MIN = 5                       # 접속 실패로 들어온 설정 모드는 5분 뒤 재시작해 다시 접속해 본다
PROBES = ("/generate_204", "/gen_204", "/hotspot-detect.html", "/library/test/success.html",
          "/connecttest.txt", "/ncsi.txt", "/redirect", "/canonical.html", "/success.txt")


def _uid_hex():
    return binascii.hexlify(machine.unique_id()).decode().upper()


def ap_name():
    return "PICO-SETUP-" + _uid_hex()[-4:]


def ap_password():
    h = hashlib.sha256(machine.unique_id() + b"pico-setup").digest()
    return binascii.hexlify(h[:4]).decode()            # 16진수 8자리: 스티커에 적어 둔다


def scan():
    """주변 Wi-Fi 이름을 신호가 센 순서로. 같은 이름은 하나로 합친다."""
    sta = network.WLAN(network.WLAN.IF_STA)
    sta.active(True)
    best = {}
    for ssid, bssid, ch, rssi, sec, hidden in sta.scan():
        name = ssid.decode("utf-8", "ignore")
        if name and rssi > best.get(name, (-999, 0))[0]:
            best[name] = (rssi, sec)
    return sorted(((n, r, s) for n, (r, s) in best.items()), key=lambda x: -x[1])


def _esc(s):
    return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")


def _page(nets, message):
    opts = "".join('<option value="{0}">{0} ({1}dBm{2})</option>'.format(
        _esc(n), r, "" if s else ", 열림") for n, r, s in nets)
    return """<!doctype html><html><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1"><title>Wi-Fi 설정</title>
<style>body{{font-family:sans-serif;max-width:420px;margin:24px auto;padding:0 16px}}
select,input,button{{width:100%;font-size:18px;padding:8px;margin:6px 0 14px;box-sizing:border-box}}
.msg{{color:#c00}}</style></head><body>
<h2>Wi-Fi 설정</h2><p class="msg">{msg}</p>
<form method="post" action="/save">
<label>Wi-Fi 이름</label><select name="ssid">{opts}</select>
<label>목록에 없으면 직접 입력</label><input name="ssid2" maxlength="32">
<label>비밀번호</label><input name="password" type="password" maxlength="63">
<button>저장하고 접속</button></form></body></html>""".format(msg=_esc(message), opts=opts)


def _check(ssid, password):
    if not 1 <= len(ssid.encode()) <= 32:
        return "Wi-Fi 이름은 1~32바이트"
    if password and not 8 <= len(password) <= 63:
        return "비밀번호는 8~63자 (열린 Wi-Fi는 비워 둔다)"
    return None


async def _dns(ip):
    """모든 이름 질문에 피코의 주소로 답한다. 스마트폰이 설정 페이지를 저절로 띄우게 된다."""
    s = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
    s.setblocking(False)
    s.bind(socket.getaddrinfo("0.0.0.0", 53)[0][-1])
    addr4 = bytes(int(x) for x in ip.split("."))
    while True:
        try:
            req, client = s.recvfrom(512)
        except OSError:                             # 받은 질문이 없음
            await asyncio.sleep_ms(50)
            continue
        try:
            end = 12                                # 질문 이름: [길이][글자]... [0]
            while req[end]:
                end += req[end] + 1
            end += 5                                # 0, 종류(2), 클래스(2)
            is_a = req[end - 4:end - 2] == b"\x00\x01"
            head = req[:2] + b"\x81\x80" + req[4:6] + (b"\x00\x01" if is_a else b"\x00\x00") + b"\x00\x00\x00\x00"
            body = req[12:end]
            if is_a:                                # A 질문에만 답을 붙인다 (이름 포인터, A, IN, TTL 60초, 4바이트)
                body += b"\xc0\x0c\x00\x01\x00\x01\x00\x00\x00\x3c\x00\x04" + addr4
            s.sendto(head + body, client)
        except (IndexError, OSError):
            pass                                    # 깨진 질문은 무시한다


def setup(reason="", led_pin=15, timeout_min=None):
    """설정 모드. 돌아오지 않는다: 저장하면 재시작, timeout_min이 지나도 재시작."""
    nets = scan()                                   # AP를 켜기 전에 검색한다
    network.country(wifi.COUNTRY)
    ap = network.WLAN(network.WLAN.IF_AP)
    ap.config(ssid=ap_name(), key=ap_password())
    ap.active(True)
    print("설정 모드({}): Wi-Fi {} / 비밀번호 {}".format(reason, ap_name(), ap_password()))
    web = MicroWeb()
    led = Pin(led_pin, Pin.OUT)

    @web.route("GET", "/")
    def index(req):
        return 200, "html", _page(nets, reason)

    async def to_portal(req):
        req.writer.write(b"HTTP/1.0 302 Found\r\nLocation: http://" + AP_IP.encode()
                         + b"/\r\nConnection: close\r\n\r\n")
        await req.writer.drain()

    for path in PROBES:                             # 스마트폰이 인터넷 연결을 확인하는 주소
        web.route("GET", path)(to_portal)

    @web.route("POST", "/save")
    async def save(req):
        form = parse_query(req.body.decode())
        ssid = form.get("ssid2") or form.get("ssid", "")
        password = form.get("password", "")
        err = _check(ssid, password)
        if err:
            await web.send(req.writer, 400, "text/html; charset=utf-8", _page(nets, err))
            return
        sec = load_json(SECRETS, {})                # 다른 비밀 정보(키 등)는 그대로 둔다
        sec.update({"ssid": ssid, "password": password})
        save_json(SECRETS, sec)
        print("저장:", ssid)
        await web.send(req.writer, 200, "text/html; charset=utf-8",
                       '<meta charset="utf-8"><h2>저장했습니다</h2><p>{}에 접속합니다. 이 창을 닫으세요.</p>'.format(_esc(ssid)))
        await asyncio.sleep(1)
        machine.reset()

    async def blink():
        while True:
            led.toggle()
            await asyncio.sleep_ms(1000)            # 느린 깜빡임 = 설정 모드

    async def main():
        await web.serve("0.0.0.0", 80)
        asyncio.create_task(_dns(AP_IP))
        asyncio.create_task(blink())
        if timeout_min:
            await asyncio.sleep(timeout_min * 60)
            print("설정 시간 끝: 재시작해 다시 접속해 본다")
            machine.reset()
        while True:
            await asyncio.sleep(3600)

    asyncio.run(main())


def connect_or_setup(button_pin=17, **kw):
    """접속되면 WLAN을 돌려준다. 아니면 설정 모드로 들어가 돌아오지 않는다."""
    sec = load_json(SECRETS, {})
    if Pin(button_pin, Pin.IN, Pin.PULL_UP).value() == 0:
        setup("버튼을 눌러 설정 모드로 들어왔습니다")
    if not sec.get("ssid"):
        setup("저장된 Wi-Fi 정보가 없습니다")
    try:
        return wifi.connect(sec["ssid"], sec.get("password", ""), **kw)
    except wifi.WifiError as e:
        # 비밀번호가 틀렸거나 공유기가 바뀌었을 수도, 잠깐 꺼졌을 수도 있다: 정해진 시간만 기다린다
        setup("{} 접속 실패: {}".format(sec["ssid"], e), timeout_min=RETRY_MIN)
