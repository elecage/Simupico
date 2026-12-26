# ch18_position.py — 목표 각도로 이동해 멈춘다 (위치 → 속도 → 듀티비의 2단 제어)
import time
from motor import Motor
from encoder import SpeedMeter
from encoder_pio import EncoderPIO
from pid import PID

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
COUNTS_PER_REV = 1400
DT_MS = 20
MIN_DUTY = 0.15
KP_POS = 3.0                     # 위치 오차 1°당 목표 속도 3rpm
MAX_RPM = 150                    # 이동 중 최고 속도
TOL_DEG = 2.0                    # 이 안에 들어오면 도착
TARGETS = (90, 360, -180, 0)     # 차례로 이동할 각도

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=MIN_DUTY)
enc = EncoderPIO(ENC_A, ENC_B)
meter = SpeedMeter(enc, COUNTS_PER_REV)
speed_pid = PID(0.003, 0.03, 0.0)


def angle():
    return enc.read() * 360 / COUNTS_PER_REV


def move_to(target_deg, timeout_ms=5000):
    speed_pid.reset()
    t0 = time.ticks_ms()
    inside = 0                                  # 허용 범위 안에 머문 주기 수
    while time.ticks_diff(time.ticks_ms(), t0) < timeout_ms:
        err = target_deg - angle()
        rpm = meter.update()
        if abs(err) < TOL_DEG:
            m.brake()
            speed_pid.reset()
            inside += 1
            if inside >= 10:                     # 0.2초 동안 머물면 도착
                return True
        else:
            inside = 0
            want = max(-MAX_RPM, min(MAX_RPM, KP_POS * err))   # 멀면 빠르게, 가까우면 느리게
            m.speed(speed_pid.update(want, rpm, DT_MS / 1000))
        time.sleep_ms(DT_MS)
    m.brake()
    return False                                 # 시간 초과 (걸림, 배선 확인)


try:
    for deg in TARGETS:
        ok = move_to(deg)
        print(f"목표 {deg:5d}° → 현재 {angle():7.1f}°  {'도착' if ok else '시간 초과'}")
        time.sleep(1)
finally:
    m.deinit()
    enc.deinit()
