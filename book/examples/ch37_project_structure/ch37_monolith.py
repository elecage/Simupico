# ch37_monolith.py — 온도 경보기를 파일 하나에 모두 쓴 기본 예제
from machine import Pin, ADC
import time

led = Pin(15, Pin.OUT)
btn = Pin(17, Pin.IN, Pin.PULL_UP)
adc = ADC(ADC.CORE_TEMP)

samples = []
alarm = False
muted_until = None
t_min, t_max = 999, -999
pressed_at = None
last_read = time.ticks_ms()

while True:
    now = time.ticks_ms()
    if time.ticks_diff(now, last_read) >= 1000:
        last_read = now
        v = adc.read_u16() * 3.3 / 65535
        samples.append(27 - (v - 0.706) / 0.001721)
        if len(samples) > 8:
            samples.pop(0)
        t = sum(samples) / len(samples)
        t_min, t_max = min(t_min, t), max(t_max, t)
        if not alarm and t >= 30.0:
            alarm = True
            print("경보 시작", round(t, 1))
        elif alarm and t <= 29.0:
            alarm = False
            print("경보 해제", round(t, 1))
        print("온도", round(t, 1), "경보" if alarm else "")
    if btn.value() == 0 and pressed_at is None:
        pressed_at = now
    elif btn.value() == 1 and pressed_at is not None:
        if time.ticks_diff(now, pressed_at) > 1000:
            print("최저", round(t_min, 1), "최고", round(t_max, 1))
        else:
            muted_until = time.ticks_add(now, 60_000)
            print("60초 동안 소리 끔")
        pressed_at = None
    if muted_until is not None and time.ticks_diff(now, muted_until) >= 0:
        muted_until = None
    led.value(alarm and muted_until is None and (now // 250) % 2)
    time.sleep_ms(10)
