# ch26_publish.py — 5초마다 칩 온도를 MQTT로 발행한다
from machine import ADC, unique_id
import time
import binascii
import wifi
from umqtt.simple import MQTTClient
from secrets import SSID, PASSWORD

BROKER = "test.mosquitto.org"       # 공개 시험용 브로커 (누구나 볼 수 있다)
DEV = "pico-" + binascii.hexlify(unique_id()).decode()[-6:]     # 보드마다 다른 이름
TOPIC = "pico-book/{}/temp".format(DEV)

sensor = ADC(ADC.CORE_TEMP)
wifi.connect(SSID, PASSWORD)
client = MQTTClient(DEV, BROKER)
client.connect()
print("발행 토픽:", TOPIC)
while True:
    v = sensor.read_u16() * 3.3 / 65535
    t = 27 - (v - 0.706) / 0.001721
    client.publish(TOPIC, "{:.2f}".format(t))
    print("발행:", "{:.2f}".format(t))
    time.sleep(5)
