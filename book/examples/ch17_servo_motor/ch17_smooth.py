# ch17_smooth.py — 최대 속도와 가속도를 지키며 움직이고, 그동안 LED도 깜빡인다
from machine import Pin
import time
from servo import load_cal
from smooth_servo import SmoothServo

SERVO_PIN = 4
LED_PIN = 15
TARGETS = (150, 0, 90, 120, 60, 90)   # 캘리브레이션한 범위 안의 각도

led = Pin(LED_PIN, Pin.OUT, value=0)
sv = SmoothServo(SERVO_PIN, *load_cal("sg90"), speed=120, accel=240, start=90)

i = 0
next_blink = time.ticks_ms()
try:
    while i < len(TARGETS):
        if not sv.busy():                       # 도착하면 잠시 멈췄다가 다음 목표
            time.sleep_ms(500)
            sv.move_to(TARGETS[i])
            print("목표", TARGETS[i], "°")
            i += 1
        sv.update()                              # 20ms마다 위치를 조금씩 옮긴다
        if time.ticks_diff(time.ticks_ms(), next_blink) >= 0:
            led.toggle()
            next_blink = time.ticks_add(next_blink, 100)
        time.sleep_ms(20)
    while sv.busy():
        sv.update()
        time.sleep_ms(20)
finally:
    sv.relax()
    led.value(0)
