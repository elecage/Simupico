# ch26_link.py — Wi-Fi와 MQTT가 끊겨도 스스로 다시 연결하는 장치
from machine import Pin, ADC, unique_id
import asyncio
import binascii
import wifi
from mqtt_link import MQTTLink
from secrets import SSID, PASSWORD

LED_PIN = 15
BROKER = "test.mosquitto.org"
DEV = "pico-" + binascii.hexlify(unique_id()).decode()[-6:]
BASE = "pico-book/" + DEV

led = Pin(LED_PIN, Pin.OUT)
sensor = ADC(ADC.CORE_TEMP)
keeper = wifi.WifiKeeper(SSID, PASSWORD)


def on_led(topic, msg):
    led.value(1 if msg == "ON" else 0)
    link.publish(BASE + "/led", "ON" if led.value() else "OFF", retain=True)


def on_connect(lk):
    lk.publish(BASE + "/status", "online", retain=True)     # Last Will의 반대: 살아 있음
    lk.publish(BASE + "/led", "ON" if led.value() else "OFF", retain=True)


link = MQTTLink(DEV, BROKER, keepalive=30, will=(BASE + "/status", "offline"),
                on_connect=on_connect)
link.subscribe(BASE + "/led/set", on_led)


async def measure():
    while True:
        v = sensor.read_u16() * 3.3 / 65535
        t = 27 - (v - 0.706) / 0.001721
        sent = link.publish(BASE + "/temp", "{:.2f}".format(t))
        print("온도 {:.2f} {}".format(t, "보냄" if sent else "보관 ({}개)".format(len(link.queue))))
        await asyncio.sleep(10)


async def main():
    asyncio.create_task(keeper.run())
    asyncio.create_task(link.run(network_ok=lambda: keeper.connected))
    await measure()


try:
    asyncio.run(main())
finally:
    link.disconnect()
    asyncio.new_event_loop()
