# ch16_ir_thermometer.py — 방사율을 고를 수 있는 비접촉 온도계 (OLED 표시, 버튼으로 조작)
from machine import I2C, Pin
import time
import ssd1306
from button import Button
from hangulfont import HangulFont
from mlx90614 import MLX90614, correct_emissivity

BTN = 17                    # 짧게: 방사율 바꾸기, 길게: 최고 온도 지우기
PERIOD_MS = 250

# (방사율, 표시 이름) — 16.5절 방사율 표의 대표값
PRESETS = [
    (1.00, "기본"),
    (0.97, "피부"),          # 검정 전기 테이프도 0.97
    (0.95, "물"),            # 고무도 0.95
    (0.90, "나무"),
]

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=100_000)   # MLX90614 때문에 100kHz
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")
ir = MLX90614(i2c)
btn = Button(BTN)

index = 0
t_max = None
next_ms = time.ticks_ms()

while True:
    ev = btn.update()
    if ev == "short":
        index = (index + 1) % len(PRESETS)
        t_max = None
    elif ev == "long":
        t_max = None
    if time.ticks_diff(time.ticks_ms(), next_ms) < 0:
        continue
    next_ms = time.ticks_add(next_ms, PERIOD_MS)

    eps, name = PRESETS[index]
    oled.fill(0)
    try:
        ta = ir.ambient()
        t = correct_emissivity(ir.object(), ta, eps)
    except OSError as e:
        font.text(oled, "센서 오류", 0, 0)
        oled.show()
        print(e)
        continue
    t_max = t if t_max is None or t > t_max else t_max
    font.text(oled, f"물체 {t:6.1f}도", 0, 0)
    font.text(oled, f"최고 {t_max:6.1f}도", 0, 16)
    font.text(oled, f"주변 {ta:6.1f}도", 0, 32)
    font.text(oled, f"방사율 {eps:.2f} {name}", 0, 48)
    oled.show()
