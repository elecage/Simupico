# ch36_ha_device.py — 책상 장치를 홈 어시스턴트에 등록해, 음성 비서(Assist)의 LLM이 다루게 한다
# 26장의 MQTT Discovery를 쓰고, 명령은 desk_tools의 도구(검사 포함)로 실행한다
from machine import unique_id
import asyncio
import binascii
import wifi
from mqtt_link import MQTTLink
from ha_mqtt import HADevice
from desk_tools import tools, read_status
from secrets import SSID, PASSWORD

BROKER = "192.168.0.50"                 # 홈 어시스턴트(Mosquitto 브로커)의 IP 주소
MQTT_USER, MQTT_PASSWORD = "pico", "pico-password"
NODE = "pico_" + binascii.hexlify(unique_id()).decode()[-6:]
NAMES = {"device": "피코 실습 장치", "light": "LED", "blind": "서보", "heater": "보드 LED", "temp": "칩 온도"}
# 36.4 개선: {"device": "책상", "light": "책상 조명", "blind": "책상 블라인드", "heater": "책상 전열기", "temp": "책상 온도"}
HEATER_MINUTES = 10                     # 홈 어시스턴트에서 켜면 이 시간 뒤 저절로 꺼진다

dev = HADevice(NODE, NAMES["device"])
T_TEMP = dev.sensor("temp", NAMES["temp"], "°C", "temperature")
T_LIGHT_CMD, T_LIGHT = dev.switch("light", NAMES["light"])
T_BLIND_CMD, T_BLIND = dev.cover("blind", NAMES["blind"])
T_HEAT_CMD, T_HEAT = dev.switch("heater", NAMES["heater"])


def publish_state(lk):
    s = read_status()
    lk.publish(T_LIGHT, "ON" if s["light"] == "on" else "OFF", retain=True)
    lk.publish(T_HEAT, "ON" if s["heater"] == "on" else "OFF", retain=True)
    if s["blind_percent"] is not None:
        lk.publish(T_BLIND, str(s["blind_percent"]), retain=True)
    lk.publish(T_TEMP, str(s["temperature_c"]))


def announce(lk):
    for topic, payload in dev.configs():
        lk.publish(topic, payload, retain=True)
    lk.publish(dev.avail, "online", retain=True)
    publish_state(lk)


def run(name, args):
    res = tools.call(name, args)            # 홈 어시스턴트가 부르든 PC가 부르든 같은 검사를 거친다
    print("홈 어시스턴트:", name, args, "→", res)
    publish_state(link)                     # 거절되었으면 원래 상태가 다시 보인다


def on_light(topic, msg):
    run("desk_light", {"on": msg == "ON"})


def on_blind(topic, msg):
    try:
        run("blind_set", {"percent": int(msg)})
    except ValueError:
        pass


def on_blind_cmd(topic, msg):               # 열기, 닫기 버튼
    run("blind_set", {"percent": 100 if msg == "OPEN" else 0})


def on_heater(topic, msg):
    if msg == "ON":
        run("heater_on", {"minutes": HEATER_MINUTES})       # 장치의 버튼으로 승인해야 켜진다
    else:
        run("heater_off", {})


def on_ha_status(topic, msg):
    if msg == "online":
        announce(link)


keeper = wifi.WifiKeeper(SSID, PASSWORD, hostname=NODE)
link = MQTTLink(NODE, BROKER, user=MQTT_USER, password=MQTT_PASSWORD, keepalive=30,
                will=(dev.avail, "offline"), on_connect=announce)
link.subscribe(T_LIGHT_CMD, on_light)
link.subscribe(T_BLIND_CMD, on_blind)
link.subscribe(T_BLIND + "/cmd", on_blind_cmd)
link.subscribe(T_HEAT_CMD, on_heater)
link.subscribe("homeassistant/status", on_ha_status)


async def report():
    while True:
        await asyncio.sleep(30)
        publish_state(link)


async def main():
    asyncio.create_task(keeper.run())
    asyncio.create_task(link.run(network_ok=lambda: keeper.connected))
    await report()


try:
    asyncio.run(main())
finally:
    link.disconnect()
    asyncio.new_event_loop()
