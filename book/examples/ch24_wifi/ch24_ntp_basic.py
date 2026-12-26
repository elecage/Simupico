# ch24_ntp_basic.py — 인터넷 시간으로 내부 RTC를 맞춘다
import time
import ntptime
import wifi
from secrets import SSID, PASSWORD

wifi.connect(SSID, PASSWORD)
print("맞추기 전:", time.localtime())
ntptime.settime()                   # 실패하면 OSError (기본 시간 제한 1초)
print("맞춘 뒤(UTC):", time.localtime())
