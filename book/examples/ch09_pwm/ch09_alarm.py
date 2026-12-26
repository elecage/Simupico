# ch09_alarm.py — 비차단 경보음: 패턴 반복, 버튼으로 확인(정지)과 재시작
from machine import Pin, PWM
import time
from button import Button

BUZZER_PIN = 18
LED_PIN = 15
BUTTON_PIN = 17

# 경보 패턴: (주파수 Hz, 시간 ms). 주파수 0은 무음
PATTERN = [
    (2000, 150), (0, 100),
    (2000, 150), (0, 100),
    (2000, 150), (0, 800),
]

buzzer = PWM(Pin(BUZZER_PIN), freq=2000, duty_u16=0)
led = Pin(LED_PIN, Pin.OUT, value=0)
btn = Button(BUTTON_PIN)


def apply(step):
    f, _ = PATTERN[step]
    if f:
        buzzer.freq(f)
        buzzer.duty_u16(32768)
        led.on()
    else:
        buzzer.duty_u16(0)
        led.off()


alarm = True                    # 경보 중인가
step = 0
step_at = time.ticks_ms()
apply(step)
print("경보 시작 - 버튼을 짧게 누르면 확인(정지), 길게 누르면 다시 시작")

try:
    while True:
        ev = btn.update()
        if ev == "short" and alarm:
            alarm = False
            buzzer.duty_u16(0)
            led.off()
            print("확인 - 경보 정지")
        elif ev == "long" and not alarm:
            alarm = True
            step = 0
            step_at = time.ticks_ms()
            apply(step)
            print("경보 다시 시작")

        if alarm:
            now = time.ticks_ms()
            if time.ticks_diff(now, step_at) >= PATTERN[step][1]:
                step_at = time.ticks_add(step_at, PATTERN[step][1])
                step = (step + 1) % len(PATTERN)
                apply(step)

        time.sleep_ms(5)
finally:
    buzzer.deinit()
    Pin(BUZZER_PIN, Pin.OUT, value=0)
    led.off()
