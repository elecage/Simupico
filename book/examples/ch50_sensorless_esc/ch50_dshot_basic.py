# ch50_dshot_basic.py — DShot으로 ESC를 무장하고 비프 명령을 보낸 뒤, 가변저항으로 스로틀을 정한다
from machine import Pin, ADC
import time
from dshot import DShot, CMD_BEEP1
from filters import read_average

ESC_PIN = 16
POT_PIN = 26
LIMIT = 0.2                          # 실습에서 쓸 최대 스로틀
DEAD = 0.02                          # 이보다 작으면 0 (멈춤)

esc = DShot(ESC_PIN, speed=300)
pot = ADC(Pin(POT_PIN))

try:
    esc.arm(1000)                    # 0을 1초 동안 보낸다
    for _ in range(2):
        esc.command(CMD_BEEP1)       # 비프 (모터가 멈춘 상태에서만)
        esc.arm(300)                 # 비프가 끝날 때까지 0을 계속 보낸다
    print("가변저항을 천천히 돌리세요. 최대", LIMIT * 100, "%")
    last = time.ticks_ms()
    while True:
        t = LIMIT * read_average(pot, 4) / 65535
        esc.throttle(t if t > DEAD else 0)
        if time.ticks_diff(time.ticks_ms(), last) > 300:
            print(f"스로틀 {t * 100:4.1f}%  DShot 값 {48 + int(t * 1999) if t > DEAD else 0}")
            last = time.ticks_ms()
        time.sleep_ms(2)             # 끊기지 않게 계속 보낸다 (약 500Hz)
finally:
    for _ in range(100):
        esc.send(0)
        time.sleep_ms(2)
    esc.deinit()
