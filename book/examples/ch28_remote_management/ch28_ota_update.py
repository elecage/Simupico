# ch28_ota_update.py — 지금 바로 새 버전을 확인하고, 있으면 받아서 적용한다
import ota
import wifi
from settings import load_secrets

OTA_URL = "http://192.168.0.10:8000/"       # PC의 배포 폴더 (끝에 / 를 붙인다)

sec = load_secrets(required=("ssid", "password", "ota_key"))
wifi.connect(sec["ssid"], sec["password"])
try:
    ota.update(OTA_URL, sec["ota_key"])     # 새 버전이 있으면 이 줄에서 재시작한다
except ota.OTAError as e:
    print("업데이트 중단:", e)
