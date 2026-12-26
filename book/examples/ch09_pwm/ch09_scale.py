# ch09_scale.py — 수동형 부저로 도레미파솔라시도
from machine import Pin, PWM
import time

BUZZER_PIN = 18

SCALE = (("도", 262), ("레", 294), ("미", 330), ("파", 349),
         ("솔", 392), ("라", 440), ("시", 494), ("도", 523))

buzzer = PWM(Pin(BUZZER_PIN), freq=SCALE[0][1], duty_u16=0)

try:
    for name, f in SCALE:
        buzzer.freq(f)                 # 음 높이 = 주파수
        buzzer.duty_u16(32768)         # 듀티비 50% → 소리 남
        print(f"{name}  {f} Hz")
        time.sleep_ms(400)
        buzzer.duty_u16(0)              # 소리 끔
        time.sleep_ms(100)
finally:
    buzzer.deinit()
    Pin(BUZZER_PIN, Pin.OUT, value=0)
