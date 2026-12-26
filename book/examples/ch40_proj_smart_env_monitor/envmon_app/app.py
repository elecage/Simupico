# app.py — 스마트 환경 모니터: 태스크를 만들어 이어 붙인다
from machine import Pin, I2C, WDT, unique_id
import asyncio
import binascii
import time
import ssd1306                                  # 14장 (mip)
import bootstate                                # 22장
import wifi                                     # 24장
from button import Button                       # 6장
from hangulfont import HangulFont               # 14장
from logger import Logger                       # 23장
from settings import Settings, load_secrets     # 28장
from mqtt_link import MQTTLink                  # 26장
from ha_mqtt import HADevice                    # 26장
from health import Health                       # 40장 (23장의 Health)
from envmon.logic import dew_point, discomfort_index, comfort_text, light_percent, Alarm
from envmon.sensors import Sensors
from envmon.screen import Screen

SDA_PIN, SCL_PIN, LIGHT_PIN, BUTTON_PIN, LED_PIN = 20, 21, 27, 17, 15
WDT_MS = 8000                                   # RP2350의 최대는 16777ms
MQTT_TIMEOUT_S = 3                              # 연결 시도는 최대 2 × 3 = 6초 동안 다른 태스크를 멈춘다
LATE_MS = 7000                                  # 태스크 보고 허용 간격: 6초 멈춤보다 길고 워치독보다 짧게
DEFAULTS = {
    "broker": "192.168.0.50",                   # 홈 어시스턴트(Mosquitto)의 IP 주소
    "measure_s": 2,
    "publish_s": 30,
    "humidity_high": 70.0,                      # 이 습도 이상이면 환기 경보
    "humidity_band": 5.0,
    "light_dark": 2000,
    "light_bright": 60000,
}

log = Logger("/log.txt")
cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets()                            # /secrets.json: ssid, password, mqtt_user, mqtt_password
node = "envmon_" + binascii.hexlify(unique_id()).decode()[-6:]
health = Health()
led = Pin(LED_PIN, Pin.OUT)

st = {"t": None, "rh": None, "dew": None, "di": None, "comfort": "", "light": 0,
      "alarm": False, "sensor_errors": 0, "wifi": False, "mqtt": False, "uptime_min": 0}

# 홈 어시스턴트에 보일 장치와 엔티티 (26장)
dev = HADevice(node, "환경 모니터", sw="envmon 1.0")
T_TEMP = dev.sensor("temp", "온도", "°C", "temperature")
T_HUM = dev.sensor("humidity", "습도", "%", "humidity")
T_DEW = dev.sensor("dew", "이슬점", "°C", "temperature")
T_DI = dev.sensor("di", "불쾌지수")
T_LIGHT = dev.sensor("light", "밝기", "%")
T_VENT = dev.binary_sensor("vent", "환기 필요", "problem")


def on_connect(lk):
    for topic, payload in dev.configs():
        lk.publish(topic, payload, retain=True)
    lk.publish(dev.avail, "online", retain=True)


keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname=node)
link = MQTTLink(node, cfg["broker"], user=sec.get("mqtt_user"), password=sec.get("mqtt_password"),
                keepalive=30, will=(dev.avail, "offline"), on_connect=on_connect,
                connect_timeout=MQTT_TIMEOUT_S)


async def measure_task(sensors, screen, alarm):
    health.register("measure", LATE_MS + cfg["measure_s"] * 1000)
    up_ms = 0
    last = time.ticks_ms()
    while True:
        r = sensors.read()
        if r is None:
            st["t"] = None
        else:
            t, rh = r
            di = discomfort_index(t, rh)
            st.update(t=t, rh=rh, dew=dew_point(t, rh), di=di, comfort=comfort_text(di),
                      alarm=alarm.update(rh))
        st["sensor_errors"] = sensors.errors
        st["light"] = light_percent(sensors.light_raw(), cfg["light_dark"], cfg["light_bright"])
        st["wifi"], st["mqtt"] = keeper.connected, link.connected
        now = time.ticks_ms()
        up_ms += time.ticks_diff(now, last)     # 차이를 더해 간다: ticks_ms()가 한 바퀴 돌아도 맞다 (8장)
        last = now
        st["uptime_min"] = up_ms // 60_000
        led.value(st["alarm"])
        screen.dirty = True
        health.beat("measure")
        await asyncio.sleep(cfg["measure_s"])


async def screen_task(screen, button):
    health.register("screen", LATE_MS)
    while True:
        if button.update() == "short":
            screen.next()
        screen.draw(st)
        health.beat("screen")
        await asyncio.sleep_ms(20)


async def publish_task():
    health.register("publish", LATE_MS + cfg["publish_s"] * 1000)
    while True:
        if st["t"] is not None:
            link.publish(T_TEMP, "{:.1f}".format(st["t"]))
            link.publish(T_HUM, "{:.0f}".format(st["rh"]))
            link.publish(T_DEW, "{:.1f}".format(st["dew"]))
            link.publish(T_DI, "{:.0f}".format(st["di"]))
        link.publish(T_LIGHT, str(st["light"]))
        link.publish(T_VENT, "ON" if st["alarm"] else "OFF", retain=True)
        health.beat("publish")
        await asyncio.sleep(cfg["publish_s"])


async def flush_task():
    while True:
        await asyncio.sleep(60)
        log.flush()


def run():
    log.info("시작 {} (부팅 이유 {}, 부팅 {}회)".format(node, bootstate.reason, bootstate.boots()))
    if cfg.ignored:
        log.warning("settings.json에서 무시한 값: {}".format(cfg.ignored))
    i2c_factory = lambda: I2C(0, sda=Pin(SDA_PIN), scl=Pin(SCL_PIN), freq=400_000)
    oled = ssd1306.SSD1306_I2C(128, 64, i2c_factory())
    screen = Screen(oled, HangulFont("/fonts/galmuri11.hgf"))
    sensors = Sensors(i2c_factory, SCL_PIN, SDA_PIN, LIGHT_PIN, log)
    alarm = Alarm(cfg["humidity_high"], cfg["humidity_band"])

    async def main():
        asyncio.create_task(keeper.run())
        asyncio.create_task(link.run(network_ok=lambda: keeper.connected))
        asyncio.create_task(measure_task(sensors, screen, alarm))
        asyncio.create_task(screen_task(screen, Button(BUTTON_PIN)))
        asyncio.create_task(publish_task())
        asyncio.create_task(flush_task())
        await health.supervise(WDT(timeout=WDT_MS), log)

    try:
        asyncio.run(main())
    except Exception as e:                      # 예상하지 못한 오류: 남기고 재시작 (23.2절)
        log.exception(e, "치명적 오류")
        log.flush()
        bootstate.reset(crash=True)
