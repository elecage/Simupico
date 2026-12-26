# app.py — OTA로 배포하는 응용 프로그램 (28.4절). BLINK_MS를 바꿔 가며 업데이트를 시험한다
from machine import Pin
import asyncio
import ota
import wifi
from microweb import MicroWeb
from settings import Settings, load_secrets

BLINK_MS = 500                      # 버전마다 바꾸면 LED 깜빡임으로 업데이트를 확인할 수 있다
HEALTHY_S = 30                      # 이 시간 동안 문제없이 돌면 새 버전을 확정한다
DEFAULTS = {"name": "pico-1", "ota_url": "http://192.168.0.10:8000/", "ota_check_min": 60}

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets(required=("ssid", "password", "ota_key"))
led = Pin(15, Pin.OUT)
web = MicroWeb()
update_now = asyncio.Event()


@web.route("GET", "/api/version")
def get_version(req):
    return {"version": ota.version(), "blink_ms": BLINK_MS}


@web.route("POST", "/api/update")
def post_update(req):
    update_now.set()                # 실제 업데이트는 ota_task가 한다
    return {"update": "checking"}


async def blink():
    while True:
        led.toggle()
        await asyncio.sleep_ms(BLINK_MS)


async def ota_task():
    await asyncio.sleep(HEALTHY_S)
    if ota.confirm():               # 30초 동안 Wi-Fi, 웹 서버, 깜빡임이 모두 돌았다
        print("OTA: 버전 {} 확정".format(ota.version()))
    while True:
        try:
            await asyncio.wait_for(update_now.wait(), cfg["ota_check_min"] * 60)
        except asyncio.TimeoutError:
            pass
        update_now.clear()
        try:
            ota.update(cfg["ota_url"], sec["ota_key"])     # 새 버전이 있으면 받아서 재시작한다
        except Exception as e:
            print("OTA 실패:", repr(e))                    # 실패해도 지금 버전으로 계속 돈다


async def run():
    print("app 버전", ota.version())
    wlan = wifi.connect(sec["ssid"], sec["password"], hostname=cfg["name"])
    await web.serve(port=80)
    print("http://{}/api/version".format(wifi.ip(wlan)))
    asyncio.create_task(blink())
    await ota_task()


def main():
    try:
        asyncio.run(run())
    finally:
        asyncio.new_event_loop()
        led.off()
