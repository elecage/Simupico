# ch42_basic.py — 10분마다 깨어나 재고, 바로 보내고, 다시 잠드는 센서 노드 (기본 예제)
# main.py로 저장해 배터리로 실행한다. GP17 버튼을 누른 채 켜면 잠들지 않는다 (22.3절)
import bootstate                                # 맨 앞에서 import (22장)
from machine import Pin, I2C
import binascii
from machine import unique_id
import wifi                                     # 24장
from umqtt.simple import MQTTClient             # 26장 (mip)
from ha_mqtt import HADevice                    # 26장
from thsensor import AHT20                      # 16장
from settings import load_secrets               # 28장

BROKER = "192.168.0.50"
SLEEP_MS = 10 * 60 * 1000

btn = Pin(17, Pin.IN, Pin.PULL_UP)
node = "node_" + binascii.hexlify(unique_id()).decode()[-6:]
dev = HADevice(node, "배터리 센서 노드")
T_TEMP = dev.sensor("temp", "온도", "°C", "temperature")
T_HUM = dev.sensor("humidity", "습도", "%", "humidity")

t, rh = AHT20(I2C(0, sda=Pin(20), scl=Pin(21))).measure()
sec = load_secrets()
wifi.connect(sec["ssid"], sec["password"])      # 기본 시간 제한 15초
c = MQTTClient(node, BROKER, keepalive=60)
c.set_last_will(dev.avail, "offline", retain=True)
c.connect()
for topic, payload in dev.configs():
    c.publish(topic, payload.encode(), retain=True)   # 한글이 들어 있으므로 bytes로 (26장)
c.publish(dev.avail, "online", retain=True)
c.publish(T_TEMP, "{:.1f}".format(t))
c.publish(T_HUM, "{:.0f}".format(rh))
c.disconnect()
print("보냄: {:.1f}°C {:.0f}%".format(t, rh))

if btn.value() == 0:
    print("개발 모드: 잠들지 않습니다")
else:
    bootstate.deepsleep(SLEEP_MS)
