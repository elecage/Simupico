# ch18_knob.py — KY-040 로터리 엔코더의 딸깍 수와 버튼을 읽는다
import time
from encoder import Encoder
from button import Button

KNOB_CLK, KNOB_DT, KNOB_SW = 20, 21, 22
COUNTS_PER_DETENT = 4            # 딸깍 한 번에 4체배 카운트 4 (제품마다 확인)

knob = Encoder(KNOB_CLK, KNOB_DT, mode=4)
btn = Button(KNOB_SW)
last = None

while True:
    clicks = round(knob.read() / COUNTS_PER_DETENT)
    if clicks != last:
        print("딸깍", clicks, " (카운트", knob.read(), ")")
        last = clicks
    if btn.update() == "short":
        knob.reset()
        print("0으로")
    time.sleep_ms(5)
