# ch26_ha.py — 홈 어시스턴트에 스스로 등록되는 장치 (MQTT Discovery)
# 온도 센서, 버튼(바이너리 센서), LED(스위치) 세 가지가 장치 하나로 나타난다
from machine import Pin, ADC, unique_id
import asyncio
import binascii
import wifi
from mqtt_link import MQTTLink
from ha_mqtt import HADevice
from secrets import SSID, PASSWORD

LED_PIN, BUTTON_PIN = 15, 17
BROKER = "192.168.0.50"             # 홈 어시스턴트(Mosquitto 브로커)의 IP 주소
MQTT_USER, MQTT_PASSWORD = "pico", "pico-password"     # 브로커에 만든 사용자
NODE = "pico_" + binascii.hexlify(unique_id()).decode()[-6:]

led = Pin(LED_PIN, Pin.OUT)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
sensor = ADC(ADC.CORE_TEMP)

dev = HADevice(NODE, "피코 실습 장치")
T_TEMP = dev.sensor("temp", "칩 온도", "°C", "temperature")
T_BTN = dev.binary_sensor("button", "버튼")
T_LED_CMD, T_LED = dev.switch("led", "LED")


def announce(lk):
    """연결될 때마다: 설정(retain) → online → 현재 상태."""
    for topic, payload in dev.configs():
        lk.publish(topic, payload, retain=True)
    lk.publish(dev.avail, "online", retain=True)
    lk.publish(T_LED, "ON" if led.value() else "OFF", retain=True)
    lk.publish(T_BTN, "ON" if btn.value() == 0 else "OFF", retain=True)


def on_led(topic, msg):
    led.value(1 if msg == "ON" else 0)
    link.publish(T_LED, "ON" if led.value() else "OFF", retain=True)


def on_ha_status(topic, msg):
    if msg == "online":                 # 홈 어시스턴트가 다시 시작됨: 설정을 다시 보낸다
        announce(link)


keeper = wifi.WifiKeeper(SSID, PASSWORD, hostname=NODE)
link = MQTTLink(NODE, BROKER, user=MQTT_USER, password=MQTT_PASSWORD, keepalive=30,
                will=(dev.avail, "offline"), on_connect=announce)
link.subscribe(T_LED_CMD, on_led)
link.subscribe("homeassistant/status", on_ha_status)


async def temperature():
    avg = None
    while True:
        for _ in range(30):             # 1초마다 재고 30초 평균을 보낸다
            v = sensor.read_u16() * 3.3 / 65535
            t = 27 - (v - 0.706) / 0.001721
            avg = t if avg is None else avg + (t - avg) / 10
            await asyncio.sleep(1)
        link.publish(T_TEMP, "{:.1f}".format(avg))


async def button():
    last = None
    while True:
        now = btn.value() == 0
        if now != last:                 # 바뀔 때만 보낸다
            last = now
            link.publish(T_BTN, "ON" if now else "OFF", retain=True)
        await asyncio.sleep_ms(50)


async def main():
    asyncio.create_task(keeper.run())
    asyncio.create_task(link.run(network_ok=lambda: keeper.connected))
    asyncio.create_task(button())
    await temperature()


try:
    asyncio.run(main())
finally:
    link.disconnect()
    asyncio.new_event_loop()
