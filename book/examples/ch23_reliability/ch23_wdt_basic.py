# ch23_wdt_basic.py — 워치독: 정해진 시간 안에 feed()하지 않으면 칩을 재시작한다
import bootstate
from machine import Pin, WDT
import time

LED_PIN, BUTTON_PIN = 15, 17
TIMEOUT_MS = 2000

print("부팅 이유:", bootstate.reason, "/ 비정상 재시작:", bootstate.crashes())
led = Pin(LED_PIN, Pin.OUT)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

if btn.value() == 0:
    print("버튼을 누른 채 시작: 워치독을 켜지 않습니다")    # 개발할 때의 탈출구
    raise SystemExit

wdt = WDT(timeout=TIMEOUT_MS)       # 이 순간부터 2초 안에 feed()해야 한다. 끌 수 없다
print("워치독 시작. 버튼을 누르면 프로그램이 멈춘 것처럼 흉내 냅니다")
while True:
    led.toggle()
    wdt.feed()                      # "아직 살아 있음"
    if btn.value() == 0:
        print("멈춤 흉내: 무한 반복에 빠짐")
        while True:                 # feed()가 없는 무한 반복 → 2초 뒤 재시작
            pass
    time.sleep_ms(200)
