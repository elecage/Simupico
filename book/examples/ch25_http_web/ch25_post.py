# ch25_post.py — 측정값을 JSON으로 PC의 수집 서버에 보낸다 (PC에서 pc/ch25_receiver.py 실행)
from machine import ADC
import time
import requests
import wifi
from secrets import SSID, PASSWORD

SERVER = "http://192.168.0.10:8000/data"    # PC의 IP 주소로 바꾼다
sensor = ADC(ADC.CORE_TEMP)


def chip_temp():
    v = sensor.read_u16() * 3.3 / 65535
    return round(27 - (v - 0.706) / 0.001721, 2)


wifi.connect(SSID, PASSWORD)
for i in range(5):
    body = {"device": "pico-lab", "seq": i, "temp": chip_temp()}
    try:
        r = requests.post(SERVER, json=body, timeout=5)     # json=: 딕셔너리를 JSON으로 보낸다
        print(i, "보냄 →", r.status_code, r.text)
        r.close()
    except OSError as e:
        print(i, "보내기 실패:", repr(e))
    time.sleep(2)
