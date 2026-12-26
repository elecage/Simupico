# ch33_emg_classify.py — 근전도 3채널로 손동작을 실시간 분류해 OLED에 표시한다 (배터리로 동작)
# emg_int8.json을 보드의 루트(/)에 올리고 main.py로 저장한다
from machine import ADC, Pin, I2C
import micropython
import time
import ssd1306
import emg
import tinynn
from features import SlidingWindow
from gesture import Smoother
from hangulfont import HangulFont
from sampler import Sampler

micropython.alloc_emergency_exception_buf(100)
RATE, SIZE, HOP = 1000, 200, 100            # 창 200ms, 0.1초마다 판단
KOREAN = {"rest": "휴식", "fist": "주먹", "open": "손 펴기", "wflex": "손목 굽힘", "wext": "손목 젖힘"}
a0, a1, a2 = ADC(26), ADC(27), ADC(28)


def read3(buf, k):
    buf[k] = a0.read_u16() >> 4
    buf[k + 1] = a1.read_u16() >> 4
    buf[k + 2] = a2.read_u16() >> 4


oled = ssd1306.SSD1306_I2C(128, 64, I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000))
font = HangulFont("/fonts/galmuri14.hgf")
model = tinynn.load("/emg_int8.json")
sm = Smoother(n=3, threshold=0.7, rest="rest")     # 0.3초 동안 창 3개 중 2개가 같아야 바꾼다
s = Sampler(read3, channels=3, n=HOP, rate=RATE, hard=True)
win = SlidingWindow(3, SIZE, HOP)
s.start()
while True:
    block = s.get()
    if block is None:
        time.sleep_ms(2)
        continue
    if not win.push(block):
        continue
    label, p = model.best(emg.extract(win.buf, 3, SIZE))
    sm.update(label, p)
    shown = sm.last                         # 후처리를 거친, 지금 유지하고 있는 동작
    oled.fill(0)
    font.text(oled, KOREAN[shown], 0, 8)
    oled.rect(0, 40, 128, 10, 1)
    oled.rect(2, 42, int(124 * p), 6, 1, True)     # 지금 창의 확률
    oled.text(label, 0, 54)
    oled.show()
