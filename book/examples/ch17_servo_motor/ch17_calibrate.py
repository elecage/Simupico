# ch17_calibrate.py — 서보의 실제 펄스 범위와 그 사이의 회전 각도를 재서 파일에 저장한다
from machine import Pin, ADC
import json
import time
from servo import Servo, CAL_PATH
from button import Button
from filters import read_average

SERVO_PIN = 4
POT_PIN = 26
BTN = 17
NAME = "sg90"                  # 파일에 저장할 이름 (서보마다 다르게)
US_MIN, US_MAX = 400, 2600     # 찾을 범위. 끝 쪽은 천천히 돌린다

sv = Servo(SERVO_PIN, US_MIN, US_MAX)
pot = ADC(Pin(POT_PIN))
btn = Button(BTN)
found = []                     # 짧게 누를 때마다 펄스 폭을 기록 (끝 2개를 쓴다)

print("가변저항을 돌려 서보가 끝에 닿기 직전 위치에서 버튼을 짧게 누르세요.")
print("양쪽 끝을 기록한 뒤 버튼을 길게 누르고, 두 끝 사이의 각도를 입력합니다.")
last_print = 0
try:
    while True:
        us = US_MIN + (US_MAX - US_MIN) * read_average(pot, 16) / 65535
        us = round(us / 5) * 5                          # 5µs 단위
        sv.write_us(us)
        ev = btn.update()
        if ev == "short":
            found.append(us)
            print("기록:", us, "µs")
        elif ev == "long" and len(found) >= 2:
            lo, hi = sorted(found[-2:])
            sv.write_us(lo)
            time.sleep(1)
            sv.write_us(hi)                             # 두 끝을 오가는 것을 각도기로 잰다
            deg = float(input("두 끝 사이의 각도(°)를 각도기로 재서 입력: "))
            try:
                with open(CAL_PATH) as f:
                    cal = json.load(f)
            except (OSError, ValueError):
                cal = {}
            cal[NAME] = [lo, hi, deg]
            with open(CAL_PATH, "w") as f:
                json.dump(cal, f)
            print(f"저장: {NAME} = {lo}~{hi} µs, {deg}° → {CAL_PATH}")
            break
        if time.ticks_diff(time.ticks_ms(), last_print) > 300:
            print("펄스", us, "µs")
            last_print = time.ticks_ms()
        time.sleep_ms(20)
finally:
    sv.relax()
