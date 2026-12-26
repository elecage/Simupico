# ch28_webrepl.py — Wi-Fi에 접속한 뒤 WebREPL을 연다. 실행이 끝나도 WebREPL은 계속 기다린다
import webrepl
import wifi
from settings import load_secrets

sec = load_secrets(required=("ssid", "password", "webrepl"))
wlan = wifi.connect(sec["ssid"], sec["password"])
webrepl.start(password=sec["webrepl"])      # 최대 9자. 포트 8266
print("WebREPL: ws://{}:8266/".format(wifi.ip(wlan)))
