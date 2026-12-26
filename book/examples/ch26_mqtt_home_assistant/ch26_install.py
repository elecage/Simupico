# ch26_install.py — MQTT 라이브러리(umqtt.simple)를 보드의 /lib에 설치한다 (처음 한 번)
import mip
import wifi
from secrets import SSID, PASSWORD

wifi.connect(SSID, PASSWORD)
mip.install("umqtt.simple")
print("설치 완료")
