# ch28_config_web.py — 웹 API로 설정을 읽고 바꾼다. 28.3절에서는 보드에 app.py로 저장한다
from machine import Pin, ADC
import asyncio
import machine
import wifi
from microweb import MicroWeb
from settings import Settings, load_secrets, mask

DEFAULTS = {"name": "pico-1", "broker": "192.168.0.50", "interval_s": 10, "threshold": 28.5, "led": True}
MAINT_FLAG = "/maint"               # 다음 부팅에서 정비 모드로 들어가라는 표시 (28.3절)

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets()
led = Pin(15, Pin.OUT)
temp_adc = ADC(ADC.CORE_TEMP)
state = {"temp": 0.0}
web = MicroWeb()


@web.route("GET", "/api/config")
def get_config(req):
    return {"settings": cfg.data, "ssid": sec["ssid"], "password": mask(sec["password"])}


@web.route("POST", "/api/config")
def set_config(req):
    try:
        body = req.json()
        if not isinstance(body, dict):
            raise ValueError("JSON 객체가 아님")
        changed = cfg.update(body)          # 모두 검사한 뒤에 저장한다
    except ValueError as e:
        return 400, "txt", str(e)
    return {"changed": changed, "settings": cfg.data}


@web.route("POST", "/api/maint")
async def maint(req):
    with open(MAINT_FLAG, "w") as f:
        f.write("1")
    await web.send(req.writer, 200, "text/plain", "restart into maintenance mode")
    await asyncio.sleep_ms(500)             # 응답이 나간 뒤에 재시작한다
    machine.reset()


async def measure():
    while True:
        t = 27 - (temp_adc.read_u16() * 3.3 / 65535 - 0.706) / 0.001721
        state["temp"] = t
        led.value(cfg["led"] and t > cfg["threshold"])
        print("{:.1f}°C (경보 {}°C, 간격 {}초)".format(t, cfg["threshold"], cfg["interval_s"]))
        await asyncio.sleep(cfg["interval_s"])     # 바뀐 간격이 다음 측정부터 적용된다


async def run():
    wlan = wifi.connect(sec["ssid"], sec["password"], hostname=cfg["name"])
    await web.serve(port=80)
    print("설정 API: http://{}/api/config".format(wifi.ip(wlan)))
    await measure()


def main():
    try:
        asyncio.run(run())
    finally:
        asyncio.new_event_loop()
        led.off()


if __name__ == "__main__":
    main()
