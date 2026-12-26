# ch25_server_async.py — asyncio 웹 서버: 대시보드 페이지, 상태 JSON API, LED 제어 API
# www/index.html을 보드의 /www 폴더에 저장한다
from machine import Pin, ADC
import asyncio
import gc
import time
import wifi
from microweb import MicroWeb
from secrets import SSID, PASSWORD

LED_PIN, BUTTON_PIN = 15, 17
led = Pin(LED_PIN, Pin.OUT)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
temp_adc = ADC(ADC.CORE_TEMP)
state = {"temp": 0.0}
t_start = time.ticks_ms()
app = MicroWeb()


@app.route("GET", "/")
async def index(req):
    await app.send_file(req.writer, "/www/index.html")      # 파일을 1KB씩 보낸다


@app.route("GET", "/api/status")
def status(req):
    return {                                                 # dict를 돌려주면 JSON으로 보낸다
        "temp": state["temp"],
        "led": led.value(),
        "button": btn.value() == 0,
        "uptime": time.ticks_diff(time.ticks_ms(), t_start) // 1000,
        "requests": app.requests,
        "mem_kb": gc.mem_free() // 1024,
    }


@app.route("POST", "/api/led")
def set_led(req):
    try:
        on = req.json()["on"]
    except (ValueError, KeyError):
        return 400, "txt", "body must be {\"on\": 0 or 1}"
    led.value(1 if on else 0)
    return {"led": led.value()}


async def measure():
    """웹 서버와 상관없이 1초마다 온도를 잰다 (21장의 태스크)."""
    avg = None
    while True:
        v = temp_adc.read_u16() * 3.3 / 65535
        t = 27 - (v - 0.706) / 0.001721
        avg = t if avg is None else avg + (t - avg) / 8
        state["temp"] = avg
        await asyncio.sleep(1)


async def main():
    wlan = wifi.connect(SSID, PASSWORD)
    await app.serve(port=80)
    print("브라우저에서 http://{}/ 를 여세요".format(wifi.ip(wlan)))
    await measure()


try:
    asyncio.run(main())
finally:
    asyncio.new_event_loop()
    led.off()
