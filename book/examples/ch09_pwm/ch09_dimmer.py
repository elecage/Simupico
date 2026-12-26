# ch09_dimmer.py — 버튼으로 켜고 끄는 조명: 부드러운 전환, 밝기 단계, 비차단
from machine import Pin, PWM
import time
from button import Button

LED_PIN = 15
BUTTON_PIN = 17

GAMMA = 2.2
LEVELS = (100, 50, 20)          # 길게 누를 때마다 바뀌는 밝기 (%)
FADE_MS = 800                   # 0% ↔ 100% 전환에 걸리는 시간
TICK_MS = 10                    # 밝기 갱신 간격

TABLE = [round(65535 * (i / 100) ** GAMMA) for i in range(101)]

led = PWM(Pin(LED_PIN), freq=1000, duty_u16=0)
btn = Button(BUTTON_PIN)

on = False
level_idx = 0
current = 0.0                   # 지금 밝기 (0~100, 실수)
target = 0                      # 목표 밝기 (0~100)
step = 100 * TICK_MS / FADE_MS    # 한 번 갱신할 때 움직일 양
next_tick = time.ticks_ms()

try:
    while True:
        # 1) 입력
        ev = btn.update()
        if ev == "short":
            on = not on
        elif ev == "long" and on:
            level_idx = (level_idx + 1) % len(LEVELS)
        new_target = LEVELS[level_idx] if on else 0
        if new_target != target:
            target = new_target
            print("목표 밝기", target, "%")

        # 2) 밝기를 목표 쪽으로 조금씩 이동 (비차단)
        now = time.ticks_ms()
        if time.ticks_diff(now, next_tick) >= 0:
            next_tick = time.ticks_add(next_tick, TICK_MS)
            if current < target:
                current = min(current + step, target)
            elif current > target:
                current = max(current - step, target)
            led.duty_u16(TABLE[round(current)])

        time.sleep_ms(1)
finally:
    led.deinit()
    Pin(LED_PIN, Pin.OUT, value=0)
