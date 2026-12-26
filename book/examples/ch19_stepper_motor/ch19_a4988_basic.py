# ch19_a4988_basic.py — STEP 핀에 펄스를 보내 NEMA17을 한 바퀴씩 돌린다 (풀 스텝)
from machine import Pin
import time

EN, MS1, MS2, MS3, STEP, DIR = 11, 10, 9, 8, 7, 6   # 모듈 핀 순서대로 피코 GP11~GP6에 (그림 19-9)
STEPS_PER_REV = 200                  # 1.8° 모터의 풀 스텝
STEP_US = 2500                       # 스텝 사이 시간 (400스텝/초 = 2회전/초)

en = Pin(EN, Pin.OUT, value=1)       # HIGH = 출력 끔
ms = [Pin(p, Pin.OUT, value=0) for p in (MS1, MS2, MS3)]   # 모두 LOW = 풀 스텝
step = Pin(STEP, Pin.OUT, value=0)
dirp = Pin(DIR, Pin.OUT, value=0)

try:
    en.value(0)                       # 드라이버 켜기 (EN은 LOW일 때 켜짐)
    for d in (1, 0):
        dirp.value(d)
        time.sleep_us(5)
        for _ in range(STEPS_PER_REV):
            step.value(1)
            time.sleep_us(2)                 # HIGH 최소 1µs
            step.value(0)
            time.sleep_us(STEP_US)
        print("방향", d, "1회전")
        time.sleep(1)
finally:
    en.value(1)                      # 끄면 코일 전류가 멈추고 유지 토크도 없어진다
