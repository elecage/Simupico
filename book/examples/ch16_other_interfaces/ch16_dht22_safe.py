# ch16_dht22_safe.py — 2초 간격을 지키고, 실패하면 다시 읽고, 그래도 안 되면 마지막 값을 표시한다
from machine import Pin
import dht
import time

DHT_PIN = 0
MIN_INTERVAL_MS = 2000      # DHT22 데이터시트의 최소 측정 간격
RETRY = 3
STALE_MS = 10_000           # 이보다 오래된 값은 믿지 않는다


class DHTReader:
    def __init__(self, pin_no):
        self.sensor = dht.DHT22(Pin(pin_no))
        self.last_try = time.ticks_add(time.ticks_ms(), -MIN_INTERVAL_MS)
        self.last_ok = None             # 마지막으로 성공한 시각
        self.value = None               # (온도, 습도)
        self.errors = 0                 # 누적 실패 횟수 (진단용)

    def update(self):
        """2초가 지났으면 한 번 읽는다. 성공 True, 실패 False, 아직 읽을 때가 아니면 None."""
        now = time.ticks_ms()
        if time.ticks_diff(now, self.last_try) < MIN_INTERVAL_MS:
            return None
        self.last_try = now
        try:
            self.sensor.measure()
        except Exception:               # 응답 없음(OSError ETIMEDOUT), 체크섬 오류
            self.errors += 1
            return False
        t, h = self.sensor.temperature(), self.sensor.humidity()
        if not (-40 <= t <= 80 and 0 <= h <= 100):    # 측정 범위 밖은 깨진 값
            self.errors += 1
            return False
        self.value = (t, h)
        self.last_ok = now
        return True

    def fresh(self):
        """마지막 성공이 STALE_MS 안이면 True."""
        return self.last_ok is not None and time.ticks_diff(time.ticks_ms(), self.last_ok) < STALE_MS


reader = DHTReader(DHT_PIN)
while True:
    r = reader.update()
    if r is not None:                   # 이번에 읽기를 시도했다
        if reader.fresh():
            t, h = reader.value
            note = "" if r else "  (이번 읽기 실패, 마지막 값)"
            print(f"온도 {t:5.1f} °C   습도 {h:5.1f} %   누적 실패 {reader.errors}{note}")
        else:
            print("센서 응답 없음 - 배선과 풀업 저항 확인")
    time.sleep_ms(100)
