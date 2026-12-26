# app.py — 제스처로 움직이는 로봇 팔: 명령 모드, 따라 하기 모드, 등록 모드
# 버튼: 짧게 = 명령 ↔ 따라 하기, 길게 = 제스처 등록. 등록한 제스처가 없으면 등록부터 한다
from machine import Pin, I2C
import time
import ssd1306                                  # 14장 (mip)
import features                                 # 31장
import knn                                      # 35장
from button import Button                       # 6장
from capture import Capture                     # 35장
from gesture import Smoother                    # 32장
from hangulfont import HangulFont               # 14장
from mpu6050 import MPU6050                     # 30장
from sampler import Sampler                     # 30장
from settings import Settings                   # 28장
from arm.arm import Arm
from arm.actions import ACTIONS, NAMES, steps
from arm.config import DEFAULTS
from arm.register import register
from arm.tilt import Tilt, to_pose

RATE, SIZE = 100, 200                           # 100Hz, 2초 창
HOP = 50                                        # 명령 모드: 0.5초 블록마다 제스처를 판단한다
BLOCK = 10                                      # 따라 하기: 0.1초 블록마다 팔을 따라 움직인다
KNN_FILE = "/knn.bin"
COMMAND, FOLLOW = "명령", "따라 하기"

cfg = Settings("/settings.json", DEFAULTS)
i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
imu = MPU6050(i2c)
oled = ssd1306.SSD1306_I2C(128, 64, i2c)
font = HangulFont("/fonts/galmuri11.hgf")
led = Pin(15, Pin.OUT)
button = Button(17)
arm = Arm(cfg.data)


def show(top, middle="", bottom=""):
    oled.fill(0)
    font.text(oled, top, 0, 0)
    font.text(oled, middle, 0, 22)
    font.text(oled, bottom, 0, 44)
    oled.show()
    print(top, "|", middle, "|", bottom)


def do_register():
    arm.stop()
    model = register(Capture(imu, button, show), show, ACTIONS + ("rest",))
    return model


def run():
    show("로봇 팔", "켜는 중")
    arm.start()                                 # 지난 자세에서 한 관절씩 켠다
    arm.start_timer()                           # 팔의 움직임은 소프트 타이머가 맡는다 (44.3절)
    try:
        model = knn.load(KNN_FILE)
    except (OSError, ValueError):
        model = None
    while model is None:                        # 처음이면 등록부터
        model = do_register()
    sm = Smoother(n=3, threshold=cfg["threshold"], rest="rest")
    tilt = Tilt(cfg["tilt"]["alpha"], RATE)
    s_cmd = Sampler(imu.read_raw, channels=6, n=HOP, rate=RATE)     # 판단(수백 ms)보다 긴 블록
    s_fol = Sampler(imu.read_raw, channels=6, n=BLOCK, rate=RATE)
    win = features.SlidingWindow(6, SIZE, HOP)
    mode, blocks, last, base, ref = COMMAND, 0, "-", None, None
    t_save = time.ticks_ms()
    s = s_cmd
    s.start()
    while True:
        e = button.update()
        if e == "short":
            s.stop()
            mode = FOLLOW if mode == COMMAND else COMMAND
            if mode == FOLLOW:
                base = list(arm.pos)            # 지금 자세를 기준으로 기울인 만큼 움직인다
                tilt = Tilt(cfg["tilt"]["alpha"], RATE)
                ref = None                      # 지금 손의 기울기를 0으로 삼는다 (44.5절)
                s = s_fol
            else:
                arm.stop()
                s = s_cmd
            win.count, sm.hist = 0, []          # 끊긴 창으로 판단하지 않는다
            s.start()
            show(mode)
        elif e == "long":
            s.stop()
            m2 = do_register()
            model = m2 or model
            mode, s = COMMAND, s_cmd
            win.count, sm.hist = 0, []
            s.start()
        block = s.get()
        if block is None:
            time.sleep_ms(5)
            continue
        blocks += 1
        if mode == FOLLOW:
            a, g = imu.a_lsb, imu.g_lsb
            for k in range(0, len(block), 6):
                tilt.update(block[k] / a, block[k + 1] / a, block[k + 2] / a, block[k + 3] / g, block[k + 4] / g)
            if ref is None:
                ref = (tilt.roll, tilt.pitch)
            roll, pitch = tilt.roll - ref[0], tilt.pitch - ref[1]
            arm.follow(to_pose(roll, pitch, base, cfg["tilt"]))
            if blocks % 5 == 0:
                show(mode, "기울기 {:.0f}° {:.0f}°".format(roll, pitch), "짧게: 명령 모드")
            continue
        if not win.push(block):
            continue
        label, dist, vote = model.predict(features.extract(features.channels(win.buf, SIZE, imu.a_lsb, imu.g_lsb)))
        event = sm.update(label or "rest", vote if label else 0.0)     # "모름"은 정지로 본다
        status = "움직이는 중" if arm.busy() else "대기"
        if event:
            led.on()
            if arm.busy():
                last = NAMES[event] + " (무시)"  # 움직이는 동안 들어온 명령은 받지 않는다
            else:
                try:
                    arm.run(steps(event, arm.pos, cfg["poses"]))
                    last = NAMES[event]
                except ValueError as err:       # 바닥에 닿는 길
                    last = "거절: " + str(err)
        else:
            led.off()
        show(mode, "제스처: " + (NAMES.get(label, label) if label else "모름"), last + " / " + status)
        if not arm.busy() and time.ticks_diff(time.ticks_ms(), t_save) > 10_000:
            arm.save()                          # 멈춘 자세를 저장한다 (바뀌었을 때만)
            t_save = time.ticks_ms()
        if s.overruns:
            print("처리가 늦어 블록을 놓침:", s.overruns)
            s.overruns = 0
