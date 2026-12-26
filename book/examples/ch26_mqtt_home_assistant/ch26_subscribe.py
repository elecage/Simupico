# ch26_subscribe.py — 명령 토픽을 구독해 LED를 켜고 끄고, 상태를 다시 발행한다
from machine import Pin, unique_id
import time
import binascii
import wifi
from umqtt.simple import MQTTClient
from secrets import SSID, PASSWORD

LED_PIN = 15
BROKER = "test.mosquitto.org"
DEV = "pico-" + binascii.hexlify(unique_id()).decode()[-6:]
CMD = "pico-book/{}/led/set".format(DEV)        # 받을 명령
STATE = "pico-book/{}/led".format(DEV)          # 알릴 상태

led = Pin(LED_PIN, Pin.OUT)


def on_message(topic, msg):                     # topic, msg는 bytes
    print("받음:", topic, msg)
    if msg == b"ON":
        led.on()
    elif msg == b"OFF":
        led.off()
    client.publish(STATE, "ON" if led.value() else "OFF", True)    # retain: 마지막 상태를 남긴다


wifi.connect(SSID, PASSWORD)
client = MQTTClient(DEV, BROKER)
client.set_callback(on_message)
client.connect()
client.subscribe(CMD)
print("명령 토픽:", CMD)
while True:
    client.check_msg()                          # 받은 메시지가 있으면 on_message를 부른다
    time.sleep_ms(100)                          # (실제로는 여기서 다른 일을 한다)
