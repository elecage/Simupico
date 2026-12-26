# ch22_sleep_compare.py — 5초에 한 번 LED를 켜는 장치를 세 가지 기다리기 방식으로 비교한다
from machine import Pin, lightsleep
import time

LED_PIN = 15
PERIOD_MS = 5000
ON_MS = 100
MODE = "light"                      # "busy", "sleep", "light" 중 하나를 골라 전류를 잰다

led = Pin(LED_PIN, Pin.OUT)
print("방식:", MODE)
for i in range(10):
    led.on()
    time.sleep_ms(ON_MS)
    led.off()
    wait = PERIOD_MS - ON_MS
    if MODE == "busy":
        t0 = time.ticks_ms()
        while time.ticks_diff(time.ticks_ms(), t0) < wait:
            pass                    # CPU가 쉬지 않고 시각을 확인한다
    elif MODE == "sleep":
        time.sleep_ms(wait)         # CPU는 쉬지만 클럭과 주변장치는 그대로
    else:
        lightsleep(wait)            # 클럭을 낮추고 PLL을 끈 채 기다린다
    print(i, time.ticks_ms())
