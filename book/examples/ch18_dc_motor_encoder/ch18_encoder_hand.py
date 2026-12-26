# ch18_encoder_hand.py — 바퀴를 손으로 돌리며 엔코더 카운트를 확인한다 (모터 전원은 꺼도 된다)
import time
from encoder import Encoder

ENC_A, ENC_B = 18, 19
MODE = 4                         # 1, 2, 4체배 가운데 하나를 골라 실행해 본다

enc = Encoder(ENC_A, ENC_B, mode=MODE)
last = None
while True:
    c = enc.read()
    if c != last:
        print(f"카운트 {c:6d}   A={enc.a.value()} B={enc.b.value()}   놓친 에지 {enc.errors}")
        last = c
    time.sleep_ms(50)
