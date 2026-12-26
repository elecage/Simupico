# ch25_weather.py — 필요한 값만 요청하고, 시간 제한·예외·간격을 지키는 날씨 확인
import gc
import time
import requests
import wifi
from secrets import SSID, PASSWORD

URL = ("https://api.open-meteo.com/v1/forecast?latitude=37.57&longitude=126.98"
       "&current=temperature_2m,relative_humidity_2m&timezone=Asia%2FSeoul")
INTERVAL_S = 15 * 60                # 15분마다 (API를 너무 자주 부르지 않는다)
TIMEOUT_S = 10


def fetch():
    """성공하면 (기온, 습도), 실패하면 None. 어떤 경우에도 연결을 닫는다."""
    r = None
    try:
        r = requests.get(URL, timeout=TIMEOUT_S)
        if r.status_code != 200:
            print("HTTP 오류:", r.status_code)
            return None
        cur = r.json()["current"]
        return cur["temperature_2m"], cur["relative_humidity_2m"]
    except (OSError, ValueError, KeyError) as e:     # 네트워크, JSON, 형식 오류
        print("가져오기 실패:", repr(e))
        return None
    finally:
        if r:
            r.close()
        gc.collect()


wlan = wifi.connect(SSID, PASSWORD)
while True:
    t0 = time.ticks_ms()
    w = fetch()
    if w:
        print("서울 {}°C, {}% ({}ms, 여유 메모리 {}KB)".format(
            w[0], w[1], time.ticks_diff(time.ticks_ms(), t0), gc.mem_free() // 1024))
    time.sleep(INTERVAL_S)
