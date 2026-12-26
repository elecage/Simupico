# ch09_melody.py — 음표 목록으로 멜로디 연주 (작은 별, 프랑스 민요)
from machine import Pin, PWM
import time

BUZZER_PIN = 18
TEMPO = 100                     # 1분에 4분음표 100개
BEAT_MS = 60000 // TEMPO        # 4분음표 하나의 길이 (600ms)
GAP_MS = 40                     # 음과 음 사이에 잠깐 끊는 시간

NOTE = {"C4": 262, "D4": 294, "E4": 330, "F4": 349,
        "G4": 392, "A4": 440, "B4": 494, "C5": 523}

# (음 이름, 박자 수). "R"은 쉼표
SONG = [
    ("C4", 1), ("C4", 1), ("G4", 1), ("G4", 1), ("A4", 1), ("A4", 1), ("G4", 2),
    ("F4", 1), ("F4", 1), ("E4", 1), ("E4", 1), ("D4", 1), ("D4", 1), ("C4", 2),
    ("G4", 1), ("G4", 1), ("F4", 1), ("F4", 1), ("E4", 1), ("E4", 1), ("D4", 2),
    ("G4", 1), ("G4", 1), ("F4", 1), ("F4", 1), ("E4", 1), ("E4", 1), ("D4", 2),
    ("C4", 1), ("C4", 1), ("G4", 1), ("G4", 1), ("A4", 1), ("A4", 1), ("G4", 2),
    ("F4", 1), ("F4", 1), ("E4", 1), ("E4", 1), ("D4", 1), ("D4", 1), ("C4", 2),
]

buzzer = PWM(Pin(BUZZER_PIN), freq=440, duty_u16=0)


def play(name, beats):
    length = BEAT_MS * beats
    if name == "R":
        buzzer.duty_u16(0)
        time.sleep_ms(length)
        return
    buzzer.freq(NOTE[name])
    buzzer.duty_u16(32768)
    time.sleep_ms(length - GAP_MS)
    buzzer.duty_u16(0)            # 같은 음이 이어져도 구분되게 잠깐 끊는다
    time.sleep_ms(GAP_MS)


try:
    for name, beats in SONG:
        play(name, beats)
finally:
    buzzer.deinit()
    Pin(BUZZER_PIN, Pin.OUT, value=0)
