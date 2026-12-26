# clock.py — 보드의 /lib 폴더에 저장
"""NTP로 시각을 맞추고 한국 시각(KST)으로 바꾼다 (24.4절).

RTC에는 UTC를 넣고, 화면과 로그에 보일 때만 9시간을 더한다.
"""
import time

KST = 9 * 3600
HOSTS = ("kr.pool.ntp.org", "time.google.com", "pool.ntp.org")
WEEK = ("월", "화", "수", "목", "금", "토", "일")


def sync_ntp(hosts=HOSTS, tries=3, timeout=2):
    """서버를 바꿔 가며 시도한다. 성공하면 맞춘 UTC 초, 모두 실패하면 None."""
    import ntptime
    ntptime.timeout = timeout
    for _ in range(tries):
        for h in hosts:
            ntptime.host = h
            try:
                ntptime.settime()               # 내부 RTC를 UTC로 맞춘다
                return time.time()
            except (OSError, OverflowError) as e:
                print("NTP 실패:", h, repr(e))
    return None


def is_set():
    """시계를 한 번이라도 맞췄는지 (초기값은 2021년 안팎)."""
    return time.localtime()[0] >= 2024


def kst(t=None):
    """UTC 초 → 한국 시각 튜플 (년, 월, 일, 시, 분, 초, 요일, 연중 일)."""
    return time.localtime((time.time() if t is None else t) + KST)


def fmt(tt=None):
    tt = kst() if tt is None else tt
    return "{:04d}-{:02d}-{:02d}({}) {:02d}:{:02d}:{:02d}".format(
        tt[0], tt[1], tt[2], WEEK[tt[6]], tt[3], tt[4], tt[5])
