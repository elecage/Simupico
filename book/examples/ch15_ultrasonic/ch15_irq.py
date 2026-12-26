# ch15_irq.py — 인터럽트로 에코 시간을 재는 동안 LED를 일정한 간격으로 깜빡인다
from machine import Pin
import time
from ultrasonic import HCSR04IRQ, us_to_cm, MIN_INTERVAL_MS

TRIG_PIN = 3
ECHO_PIN = 2
LED_PIN = "LED"                  # 보드 LED (1.5절). 배선이 필요 없다
BLINK_MS = 50

sensor = HCSR04IRQ(TRIG_PIN, ECHO_PIN)
led = Pin(LED_PIN, Pin.OUT, value=0)

next_measure = time.ticks_ms()
next_blink = time.ticks_ms()
measuring = False

try:
    while True:
        now = time.ticks_ms()
        if not measuring and time.ticks_diff(now, next_measure) >= 0:
            measuring = sensor.start()          # 트리거만 보내고 바로 돌아온다
            next_measure = time.ticks_add(now, MIN_INTERVAL_MS)
        if measuring:
            t = sensor.result()                 # 측정 중이면 None
            if t is not None:
                measuring = False
                if t < 0:
                    print("측정 실패:", t)
                else:
                    print(f"{us_to_cm(t):6.1f} cm")
        if time.ticks_diff(now, next_blink) >= 0:   # 측정과 상관없이 50ms마다
            led.toggle()
            next_blink = time.ticks_add(next_blink, BLINK_MS)
        time.sleep_ms(1)
finally:
    led.off()
