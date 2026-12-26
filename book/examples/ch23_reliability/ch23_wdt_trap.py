# ch23_wdt_trap.py — 타이머 콜백에서 feed()하면 주 프로그램이 멈춰도 재시작되지 않는다
from machine import WDT, Timer
import time

wdt = WDT(timeout=2000)
tim = Timer(period=500, callback=lambda t: wdt.feed())    # 잘못된 방법

for i in range(5):
    print("정상 동작", i)
    time.sleep(1)
print("주 프로그램이 멈춤 (무한 대기)")
while True:
    time.sleep(1)                   # 아무 일도 하지 않지만 타이머가 계속 feed()한다
