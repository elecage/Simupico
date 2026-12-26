# ch15_parking.py — 거리에 따라 삐 소리 간격이 짧아지고 OLED에 거리를 보여 주는 주차 보조 장치
from machine import Pin, PWM, I2C
import time
import framebuf
import ssd1306
from hangulfont import HangulFont
from ultrasonic import HCSR04IRQ, DistanceFilter, us_to_cm, MIN_INTERVAL_MS

TRIG_PIN = 3
ECHO_PIN = 2
BUZZER_PIN = 18
BEEP_MS = 60                # 삐 소리 한 번의 길이
FULL_CM = 150               # 막대가 가득 차는 거리

# (이 거리보다 가까우면, 삐 소리 간격 ms, 표시할 글자). 간격 0은 계속 울림, None은 무음
ZONES = [
    (10, 0, "정지"),
    (30, 150, "위험"),
    (60, 400, "주의"),
    (100, 800, "접근"),
]

sensor = HCSR04IRQ(TRIG_PIN, ECHO_PIN)
filt = DistanceFilter(n=5)
buzzer = PWM(Pin(BUZZER_PIN), freq=2000, duty_u16=0)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")


def zone_of(d):
    """거리에 맞는 (삐 소리 간격, 글자)."""
    if d is None:
        return None, "없음"
    for limit, period, label in ZONES:
        if d < limit:
            return period, label
    return None, "안전"


_tmp = framebuf.FrameBuffer(bytearray(8), 8, 8, framebuf.MONO_HLSB)


def big_text(fb, s, x, y, scale):
    """8×8 글자를 scale배로 키워 그린다 (14.5절)."""
    for ch in s:
        _tmp.fill(0)
        _tmp.text(ch, 0, 0, 1)
        for py in range(8):
            for px in range(8):
                if _tmp.pixel(px, py):
                    fb.rect(x + px * scale, y + py * scale, scale, scale, 1, True)
        x += 8 * scale


def draw(d, label):
    oled.fill(0)
    font.text(oled, label, 0, 0)
    if d is None:
        big_text(oled, "---", 40, 4, 3)
    else:
        big_text(oled, f"{d:3.0f}", 40, 4, 3)       # 정수 cm를 3배 크기로
        oled.text("cm", 112, 20)
        w = int(min(d, FULL_CM) / FULL_CM * 124)
        oled.rect(2, 44, w, 16, 1, True)            # 가까울수록 막대가 짧아진다
    oled.rect(0, 42, 128, 20, 1)
    oled.show()


distance = None
period, label = None, "없음"
measuring = False
next_measure = time.ticks_ms()
beep_on = False
beep_at = time.ticks_ms()

try:
    while True:
        now = time.ticks_ms()

        # 1. 측정: 트리거를 보내고, 끝났는지만 확인한다 (기다리지 않는다)
        if not measuring and time.ticks_diff(now, next_measure) >= 0:
            measuring = sensor.start()
            next_measure = time.ticks_add(now, MIN_INTERVAL_MS)
        if measuring:
            t = sensor.result()
            if t is not None:
                measuring = False
                distance = filt.update(None if t < 0 else us_to_cm(t))
                period, label = zone_of(distance)
                draw(distance, label)

        # 2. 부저: 구간에 맞는 간격으로 삐 소리
        if period == 0:
            buzzer.duty_u16(32768)
            beep_on = True
        elif period is None:
            buzzer.duty_u16(0)
            beep_on = False
        elif beep_on and time.ticks_diff(now, beep_at) >= BEEP_MS:
            buzzer.duty_u16(0)
            beep_on = False
        elif not beep_on and time.ticks_diff(now, beep_at) >= period:
            buzzer.duty_u16(32768)
            beep_on = True
            beep_at = now

        time.sleep_ms(2)
finally:
    buzzer.deinit()
    Pin(BUZZER_PIN, Pin.OUT, value=0)
    oled.fill(0)
    oled.show()
