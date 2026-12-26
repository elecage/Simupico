# ch05_drive_strength.py — 구동 강도를 바꿔 가며 출력 전압을 비교한다
from machine import Pin
import time
import padctrl

LED_PIN = 15

led = Pin(LED_PIN, Pin.OUT, value=1)

for strength in (padctrl.DRIVE_2MA, padctrl.DRIVE_4MA,
                 padctrl.DRIVE_8MA, padctrl.DRIVE_12MA):
    padctrl.set_drive(LED_PIN, strength)
    print(padctrl.pad_info(LED_PIN), "- 멀티미터로 GP15 전압을 재세요")
    time.sleep(5)

padctrl.set_drive(LED_PIN, padctrl.DRIVE_4MA)   # 기본값으로 되돌림
led.off()
