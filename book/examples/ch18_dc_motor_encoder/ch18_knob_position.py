# ch18_knob_position.py — 로터리 엔코더 손잡이를 돌린 만큼 모터 축이 따라 돈다
import time
from motor import Motor
from encoder import Encoder, SpeedMeter
from encoder_pio import EncoderPIO
from button import Button
from pid import PID

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
KNOB_CLK, KNOB_DT, KNOB_SW = 20, 21, 22
COUNTS_PER_REV = 1400
COUNTS_PER_DETENT = 4
DEG_PER_CLICK = 15               # 딸깍 한 번에 15° (20번에 300°)
DT_MS = 20
KP_POS, MAX_RPM, TOL_DEG = 3.0, 150, 2.0

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=0.15)
enc = EncoderPIO(ENC_A, ENC_B, sm_id=0)          # 모터 엔코더는 PIO
knob = Encoder(KNOB_CLK, KNOB_DT, mode=4)        # 손잡이는 느리므로 인터럽트로 충분
btn = Button(KNOB_SW)
meter = SpeedMeter(enc, COUNTS_PER_REV)
speed_pid = PID(0.003, 0.03, 0.0)
last_print = 0

try:
    while True:
        if btn.update() == "short":              # 버튼: 지금 위치를 0으로
            enc.reset()
            knob.reset()
        target = round(knob.read() / COUNTS_PER_DETENT) * DEG_PER_CLICK
        pos = enc.read() * 360 / COUNTS_PER_REV
        err = target - pos
        rpm = meter.update()
        if abs(err) < TOL_DEG:
            m.brake()
            speed_pid.reset()
        else:
            want = max(-MAX_RPM, min(MAX_RPM, KP_POS * err))
            m.speed(speed_pid.update(want, rpm, DT_MS / 1000))
        if time.ticks_diff(time.ticks_ms(), last_print) > 200:
            print(f"목표 {target:5d}°  현재 {pos:7.1f}°")
            last_print = time.ticks_ms()
        time.sleep_ms(DT_MS)
finally:
    m.deinit()
    enc.deinit()
