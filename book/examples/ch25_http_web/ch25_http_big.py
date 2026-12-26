# ch25_http_big.py — 큰 응답을 한꺼번에 받으면 메모리가 모자란다
import gc
import requests
import wifi
from secrets import SSID, PASSWORD

# 7일 동안 1시간 간격 예보: 숫자 수천 개가 든 큰 JSON
URL = ("https://api.open-meteo.com/v1/forecast?latitude=37.57&longitude=126.98"
       "&hourly=temperature_2m,relative_humidity_2m,dew_point_2m,precipitation_probability,"
       "wind_speed_10m,wind_direction_10m&forecast_days=7")

wifi.connect(SSID, PASSWORD, verbose=False)
gc.collect()
print("시작 여유 메모리: {}KB".format(gc.mem_free() // 1024))
r = requests.get(URL)
try:
    print("본문 길이: {}바이트".format(len(r.content)))
    print("본문을 받은 뒤 여유: {}KB".format(gc.mem_free() // 1024))
    data = r.json()
    print("JSON으로 바꾼 뒤 여유: {}KB".format(gc.mem_free() // 1024))
finally:
    r.close()
