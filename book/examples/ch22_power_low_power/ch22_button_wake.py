# ch22_button_wake.py — lightsleep을 짧게 나눠 자면서 버튼(또는 RTC 알람 핀)을 확인한다
from machine import Pin, lightsleep
import time

LED_PIN, BUTTON_PIN = 15, 17
SLICE_MS = 100                      # 이 간격마다 깨어나 확인한다 (반응 시간 최대 0.1초)

led = Pin(LED_PIN, Pin.OUT)
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)

presses = 0
awake_us = 0                        # 깨어 있던 시간의 합
t_start = time.ticks_ms()
while presses < 5:
    t0 = time.ticks_us()
    if btn.value() == 0:            # 누름 (DS3231 SQW처럼 LOW가 되는 신호도 같은 방법)
        presses += 1
        led.on()
        time.sleep_ms(200)          # 할 일을 한다
        led.off()
        while btn.value() == 0:     # 뗄 때까지 기다린다
            time.sleep_ms(10)
        print("눌림", presses)
    awake_us += time.ticks_diff(time.ticks_us(), t0)
    lightsleep(SLICE_MS)

total_ms = time.ticks_diff(time.ticks_ms(), t_start)
print("전체 {}ms 중 깨어 있던 시간 {:.1f}%".format(total_ms, awake_us / 10 / total_ms))
