# ch28_ota_basic.py — 서버에서 app.py 하나를 받아 덮어쓰고 재시작한다
import machine
import requests
import wifi
from settings import load_secrets

URL = "http://192.168.0.10:8000/app.py"     # PC에서 python -m http.server 8000

sec = load_secrets()
wifi.connect(sec["ssid"], sec["password"])
r = requests.get(URL)
code = r.content                            # 파일 전체를 메모리로 받는다
r.close()
with open("/app.py", "wb") as f:            # 기존 app.py를 바로 덮어쓴다
    f.write(code)
print("app.py 저장: {}바이트. 재시작".format(len(code)))
machine.reset()
