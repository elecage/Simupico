# ch28_setup_basic.py — AP를 열고 웹 폼으로 Wi-Fi 이름과 비밀번호를 입력받는다
import asyncio
import machine
import network
from microweb import MicroWeb, parse_query
from safefile import load_json, save_json

AP_SSID, AP_PASSWORD = "PICO-SETUP", "pico12345"
FORM = """<!doctype html><meta charset="utf-8"><meta name="viewport" content="width=device-width">
<h2>Wi-Fi 설정</h2><form method="post" action="/save">
Wi-Fi 이름 <input name="ssid"><br>비밀번호 <input name="password" type="password"><br>
<button>저장</button></form>"""

network.country("KR")
ap = network.WLAN(network.WLAN.IF_AP)
ap.config(ssid=AP_SSID, key=AP_PASSWORD)
ap.active(True)
web = MicroWeb()


@web.route("GET", "/")
def index(req):
    return 200, "html", FORM


@web.route("POST", "/save")
async def save(req):
    form = parse_query(req.body.decode())   # "ssid=HomeNet&password=..." → dict
    sec = load_json("/secrets.json", {})
    sec.update({"ssid": form.get("ssid", ""), "password": form.get("password", "")})
    save_json("/secrets.json", sec)         # 28.1절의 비밀 정보 파일에 저장한다
    await web.send(req.writer, 200, "text/html; charset=utf-8",
                   '<meta charset="utf-8">저장했습니다. 재시작합니다.')
    await asyncio.sleep(1)
    machine.reset()


async def main():
    await web.serve(port=80)
    print("스마트폰을 {}에 접속하고 http://192.168.4.1 을 여세요".format(AP_SSID))
    while True:
        await asyncio.sleep(3600)


asyncio.run(main())
