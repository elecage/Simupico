# ch22_deepsleep_basic.py — deepsleep에서 깨어나면 프로그램이 처음부터 다시 시작한다
# main.py로 저장해 USB 충전기나 배터리로 실행한다. GP17 버튼을 누른 채 켜면 잠들지 않는다
from machine import Pin, reset_cause, deepsleep, WDT_RESET
import time

LED_PIN, BUTTON_PIN = 15, 17
SLEEP_MS = 5000

count = 0                           # 깨어날 때마다 0부터 다시 시작한다
led = Pin(LED_PIN, Pin.OUT)

print("reset_cause:", "WDT_RESET" if reset_cause() == WDT_RESET else "PWRON_RESET")
for _ in range(3):                  # 깨어났다는 표시로 세 번 깜빡인다
    led.on()
    time.sleep_ms(50)
    led.off()
    time.sleep_ms(150)
count += 1
print("count =", count)
if Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP).value() == 0:
    raise SystemExit                # 탈출구: 잠들지 않고 REPL로 돌아간다
deepsleep(SLEEP_MS)                 # 이 아래 줄은 실행되지 않는다
print("여기는 실행되지 않음")
