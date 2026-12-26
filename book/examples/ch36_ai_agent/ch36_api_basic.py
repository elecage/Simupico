# ch36_api_basic.py — 장치 기능마다 웹 주소(API)를 하나씩 만든다 (25장 방식)
import asyncio
import wifi
from microweb import MicroWeb
from desk_tools import desk_light, blind_set, read_status
from secrets import SSID, PASSWORD

app = MicroWeb()


@app.route("POST", "/api/light")
def light(req):
    return desk_light(req.json()["on"])


@app.route("POST", "/api/blind")
def blind(req):
    return blind_set(req.json()["percent"])


@app.route("GET", "/api/status")
def status(req):
    return read_status()


async def main():
    wlan = wifi.connect(SSID, PASSWORD)
    await app.serve(port=80)
    print("주소: http://{}/api/status".format(wifi.ip(wlan)))
    while True:
        await asyncio.sleep(3600)


asyncio.run(main())
