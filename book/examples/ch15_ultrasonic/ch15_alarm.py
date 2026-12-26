# ch15_alarm.py — 물체가 30cm 안으로 들어오면 LED와 부저로 알린다
from machine import Pin, PWM
import time
from ultrasonic import HCSR04, DistanceFilter

TRIG_PIN = 3
ECHO_PIN = 2
LED_PIN = "LED"                  # 보드 LED (1.5절). 배선이 필요 없다
BUZZER_PIN = 18

ALARM_ON_CM = 30            # 이보다 가까우면 경보
ALARM_OFF_CM = 35           # 이보다 멀어져야 경보 해제 (히스테리시스)

sensor = HCSR04(TRIG_PIN, ECHO_PIN)
filt = DistanceFilter(n=5)
led = Pin(LED_PIN, Pin.OUT, value=0)
buzzer = PWM(Pin(BUZZER_PIN), freq=2000, duty_u16=0)
alarm = False

try:
    while True:
        d = filt.update(sensor.distance_cm())   # 60ms 간격으로 측정
        if d is not None and d < ALARM_ON_CM and not alarm:
            alarm = True
            led.on()
            buzzer.duty_u16(32768)
            print(f"경보: {d:.1f} cm")
        elif alarm and (d is None or d > ALARM_OFF_CM):
            alarm = False
            led.off()
            buzzer.duty_u16(0)
            print("해제")
finally:
    buzzer.deinit()
    Pin(BUZZER_PIN, Pin.OUT, value=0)
    led.off()
