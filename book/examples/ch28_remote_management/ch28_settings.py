# ch28_settings.py — 설정(settings.json)과 비밀 정보(secrets.json)를 나눠 읽는다
import wifi
from settings import Settings, load_secrets, mask

DEFAULTS = {                    # 이름, 형식, 기본값을 코드가 정한다
    "name": "pico-1",
    "broker": "192.168.0.50",
    "interval_s": 10,
    "threshold": 28.5,
    "led": True,
}

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets()                        # /secrets.json: ssid, password가 꼭 있어야 한다
print("설정:", cfg.data)
if cfg.ignored:
    print("버린 항목:", cfg.ignored)
print("Wi-Fi: {} / {}".format(sec["ssid"], mask(sec["password"])))   # 비밀번호는 가려서 출력

wlan = wifi.connect(sec["ssid"], sec["password"], hostname=cfg["name"])
print("접속:", wifi.ip(wlan))

print("바뀐 항목:", cfg.update({"interval_s": 30, "threshold": 30}))
try:
    cfg.update({"interval_s": "60"})        # 형식이 틀린 값은 저장하지 않는다
except ValueError as e:
    print("거부:", e)
