# app.py — 부품을 이어 붙여 장치의 동작을 만든다
import time
from button import Button                       # 6장
from tempalarm.logic import MovingAverage, Hysteresis, MinMax
from tempalarm.hw import ChipTemp, Blinker
import config


def run():
    sensor = ChipTemp()
    blinker = Blinker(config.LED_PIN)
    button = Button(config.BUTTON_PIN)
    avg = MovingAverage(config.AVERAGE_N)
    alarm = Hysteresis(config.ALARM_HIGH, config.ALARM_BAND)
    stats = MinMax()
    muted_until = None                          # 소리를 끈 동안만 끝나는 시각을 둔다
    last_read = time.ticks_add(time.ticks_ms(), -config.READ_MS)
    try:
        while True:
            now = time.ticks_ms()
            if time.ticks_diff(now, last_read) >= config.READ_MS:
                last_read = now
                t = avg.add(sensor.read())
                stats.add(t)
                change = alarm.update(t)
                if change:
                    print("경보", "시작" if change == "on" else "해제", round(t, 1))
                print("온도", round(t, 1), "경보" if alarm.on else "")
            event = button.update()
            if event == "short":
                muted_until = time.ticks_add(now, config.MUTE_MS)
                print("{}초 동안 소리 끔".format(config.MUTE_MS // 1000))
            elif event == "long":
                print("최저", round(stats.min, 1), "최고", round(stats.max, 1))
            if muted_until is not None and time.ticks_diff(now, muted_until) >= 0:
                muted_until = None              # 끝난 시각과 계속 비교하면 약 6일 뒤 ticks가 돌아 다시 꺼진다
            blinker.active = alarm.on and muted_until is None
            blinker.update(now)
            time.sleep_ms(10)
    finally:
        blinker.off()
