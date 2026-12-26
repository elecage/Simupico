# ch08_traffic_light.py — 상태 기계로 만든 보행자 버튼 신호등
from machine import Pin
import time
from button import Button

CAR_RED_PIN, CAR_YELLOW_PIN, CAR_GREEN_PIN = 11, 12, 13   # 차량 신호등
PED_RED_PIN, PED_GREEN_PIN = 14, 15                       # 보행자 신호등
BUTTON_PIN = 17

MIN_GREEN_MS = 5000      # 차량 초록 최소 유지 시간
YELLOW_MS = 2000         # 차량 노랑
WALK_MS = 5000           # 보행 초록 켜짐
FLASH_MS = 4000          # 보행 초록 점멸
CLEAR_MS = 1000          # 전체 빨강 (남은 보행자가 건널 여유)
FLASH_HALF_MS = 500      # 점멸: 0.5초 켜짐, 0.5초 꺼짐

car_red = Pin(CAR_RED_PIN, Pin.OUT, value=0)
car_yellow = Pin(CAR_YELLOW_PIN, Pin.OUT, value=0)
car_green = Pin(CAR_GREEN_PIN, Pin.OUT, value=0)
ped_red = Pin(PED_RED_PIN, Pin.OUT, value=0)
ped_green = Pin(PED_GREEN_PIN, Pin.OUT, value=0)
btn = Button(BUTTON_PIN)

LEDS = (car_red, car_yellow, car_green, ped_red, ped_green)

GREEN, YELLOW, WALK, FLASH, CLEAR = 0, 1, 2, 3, 4      # 상태 이름
NAMES = ("GREEN", "YELLOW", "WALK", "FLASH", "CLEAR")

# 상태별 LED: (차량 빨강, 차량 노랑, 차량 초록, 보행 빨강, 보행 초록)
LAMPS = (
    (0, 0, 1, 1, 0),     # GREEN  : 차량 초록, 보행 빨강
    (0, 1, 0, 1, 0),     # YELLOW : 차량 노랑, 보행 빨강
    (1, 0, 0, 0, 1),     # WALK   : 차량 빨강, 보행 초록
    (1, 0, 0, 0, 1),     # FLASH  : 차량 빨강, 보행 초록 점멸
    (1, 0, 0, 1, 0),     # CLEAR  : 차량 빨강, 보행 빨강
)


def enter(new_state):
    """상태에 들어갈 때 한 번만 실행되는 일: LED 설정과 시각 기록."""
    global state, entered_at, flash_at
    state = new_state
    entered_at = time.ticks_ms()
    flash_at = entered_at
    for led, on in zip(LEDS, LAMPS[state]):
        led.value(on)
    print("상태:", NAMES[state])


request = False                        # 보행자 요청이 있었는가
enter(GREEN)

try:
    while True:
        now = time.ticks_ms()
        in_state = time.ticks_diff(now, entered_at)   # 현재 상태에 머문 시간

        # 입력: 버튼 (비차단). 차량 초록일 때만 요청으로 받는다
        if btn.update() == "short" and state == GREEN and not request:
            request = True
            print("보행자 요청")

        # 상태별 동작과 전이
        if state == GREEN:
            if request and in_state >= MIN_GREEN_MS:
                request = False
                enter(YELLOW)
        elif state == YELLOW:
            if in_state >= YELLOW_MS:
                enter(WALK)
        elif state == WALK:
            if in_state >= WALK_MS:
                enter(FLASH)
        elif state == FLASH:
            if time.ticks_diff(now, flash_at) >= FLASH_HALF_MS:
                flash_at = time.ticks_add(flash_at, FLASH_HALF_MS)
                ped_green.toggle()
            if in_state >= FLASH_MS:
                enter(CLEAR)
        elif state == CLEAR:
            if in_state >= CLEAR_MS:
                enter(GREEN)

        time.sleep_ms(5)
finally:
    for led in LEDS:
        led.off()
