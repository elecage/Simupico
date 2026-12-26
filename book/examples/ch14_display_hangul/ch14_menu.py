# ch14_menu.py — 버튼 3개로 조작하는 한글 메뉴
from machine import I2C, Pin, ADC
import gc
import os
import time
import ssd1306
import chipsensor
from button import Button
from hangulfont import HangulFont
from menu import Menu

UP, DOWN, OK = 16, 17, 19
SAVER_MS = 60_000                                  # 아무 조작이 없으면 60초 뒤 화면 끄기

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")
pot = ADC(26)
up, down, ok = Button(UP), Button(DOWN), Button(OK)

main = Menu("메인 메뉴", ["시계", "센서", "화면 밝기", "정보", "화면 끄기"], font)
brightness = 255


def draw_clock():
    t = time.localtime()
    oled.fill(0)
    font.text(oled, "시계", 0, 0)
    font.text(oled, "%04d년 %d월 %d일" % t[:3], 0, 20)
    oled.text("%02d:%02d:%02d" % t[3:6], 32, 44)


def draw_sensor():
    percent = pot.read_u16() * 100 // 65535
    oled.fill(0)
    font.text(oled, "센서", 0, 0)
    font.text(oled, "칩 온도 %.1f도" % chipsensor.read_temp(), 0, 18)
    font.text(oled, "가변저항 %d%%" % percent, 0, 34)
    oled.rect(0, 52, 128, 10, 1)
    oled.rect(2, 54, 124 * percent // 100, 6, 1, True)


def draw_brightness():
    oled.fill(0)
    font.text(oled, "화면 밝기", 0, 0)
    font.text(oled, "위·아래로 조절", 0, 18)
    oled.rect(0, 40, 128, 12, 1)
    oled.rect(2, 42, 124 * brightness // 255, 8, 1, True)


def draw_info():
    gc.collect()
    oled.fill(0)
    font.text(oled, "정보", 0, 0)
    font.text(oled, "펌웨어 " + os.uname().release, 0, 18)
    font.text(oled, "빈 RAM %dKB" % (gc.mem_free() // 1024), 0, 34)


SCREENS = {"시계": draw_clock, "센서": draw_sensor, "화면 밝기": draw_brightness, "정보": draw_info}

screen = None                   # None이면 메인 메뉴, 아니면 들어간 화면의 이름
dirty = True                    # 화면을 다시 그려야 하면 True
last_input = time.ticks_ms()
last_draw = 0
display_on = True

while True:
    events = (up.update(), down.update(), ok.update())
    now = time.ticks_ms()

    if any(events):
        last_input = now
        if not display_on:                         # 꺼진 화면은 아무 버튼으로나 켠다
            oled.poweron()
            display_on = True
            dirty = True
            events = (None, None, None)            # 깨우는 버튼은 동작으로 처리하지 않는다
    e_up, e_down, e_ok = events

    if screen is None:                             # 메인 메뉴
        if e_up == "short":
            main.move(-1); dirty = True
        elif e_down == "short":
            main.move(1); dirty = True
        elif e_ok == "short":
            name = main.items[main.sel]
            if name == "화면 끄기":
                oled.poweroff(); display_on = False
            else:
                screen = name; dirty = True
    else:                                          # 들어간 화면
        if e_ok == "long":                         # 길게 누르면 메뉴로
            screen = None; dirty = True
        elif screen == "화면 밝기" and e_up == "short":
            brightness = min(255, brightness + 32); oled.contrast(brightness); dirty = True
        elif screen == "화면 밝기" and e_down == "short":
            brightness = max(1, brightness - 32); oled.contrast(brightness); dirty = True
        elif screen in ("시계", "센서") and time.ticks_diff(now, last_draw) >= 500:
            dirty = True                           # 시계와 센서는 0.5초마다 새로 그린다

    if display_on and time.ticks_diff(now, last_input) > SAVER_MS:
        oled.poweroff(); display_on = False        # 화면 보호 (14.12절)

    if dirty and display_on:
        if screen is None:
            main.draw(oled)
        else:
            SCREENS[screen]()
        oled.show()
        dirty = False
        last_draw = now
    time.sleep_ms(10)
