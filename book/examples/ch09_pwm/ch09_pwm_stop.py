# ch09_pwm_stop.py — deinit()만 하면 출력이 어느 상태로 멈추는지 확인
from machine import Pin, PWM
import time
import random

LED_PIN = 15
TRIALS = 8

for n in range(TRIALS):
    led = PWM(Pin(LED_PIN), freq=10, duty_u16=32768)   # 0.1초 주기, 50%
    time.sleep_ms(500 + random.randint(0, 99))         # 아무 순간에나
    led.deinit()                                       # 정지
    level = Pin(LED_PIN).value()                       # 핀의 실제 레벨 읽기
    print(f"{n + 1}회: 정지 후 출력 {level}", "(LED 켜진 채 멈춤)" if level else "")
    time.sleep(1)

# 안전한 정지: deinit() 후 일반 출력 핀으로 되돌려 0을 내보낸다
Pin(LED_PIN, Pin.OUT, value=0)
print("일반 출력으로 전환:", Pin(LED_PIN).value())
