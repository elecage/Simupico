# ch25_http_get.py — 웹 API를 불러 현재 날씨(JSON)를 받는다
import requests
import wifi
from secrets import SSID, PASSWORD

URL = ("https://api.open-meteo.com/v1/forecast?latitude=37.57&longitude=126.98"
       "&current=temperature_2m,relative_humidity_2m,wind_speed_10m&timezone=Asia%2FSeoul")

wifi.connect(SSID, PASSWORD)
r = requests.get(URL)
print("상태 코드:", r.status_code)
print("본문 길이:", len(r.content), "바이트")
data = r.json()                     # JSON 문자열 → 딕셔너리
r.close()
cur = data["current"]
print("시각:", cur["time"])
print("기온: {}°C, 습도: {}%, 바람: {}km/h".format(
    cur["temperature_2m"], cur["relative_humidity_2m"], cur["wind_speed_10m"]))
