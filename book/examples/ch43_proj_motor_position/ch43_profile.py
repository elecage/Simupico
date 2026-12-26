# ch43_profile.py — 이동 프로파일 + 위치 PID + 속도 피드포워드 (Thonny 플로터용)
# posctl_app/lib/posctl 폴더를 보드의 /lib/posctl에 저장한 뒤 실행한다
import time
from motor import Motor                         # 18장
from encoder_pio import EncoderPIO
from posctl import law, logic                   # 43장

PWMA, AIN2, AIN1, STBY = 6, 7, 8, 9
ENC_A, ENC_B = 18, 19
PLAN = ((0, 360), (2000, 0), (4000, 0))         # (시각 ms, 목표 각도)

m = Motor(PWMA, AIN1, AIN2, STBY, min_duty=0.15)
enc = EncoderPIO(ENC_A, ENC_B)
S = law.N * [0]                                 # 이 예제는 메인 루프에서 돌므로 리스트로 충분하다
for k, v in logic.gains_to_int(logic.DEFAULTS).items():
    S[k] = v

t0 = time.ticks_ms()
due = t0
try:
    while True:
        now = time.ticks_diff(time.ticks_ms(), t0)
        if now > PLAN[-1][0]:
            break
        tg = [deg for t, deg in PLAN if now >= t][-1]
        S[law.TGT] = logic.deg_to_q8(tg)        # 목표만 바꾼다. 기준 위치는 프로파일이 옮긴다
        S[law.HB] = logic.HB_TICKS
        u = law.step(S, enc.read(), False)
        if S[law.STATE] == law.FAULTED:
            print("고장:", logic.FAULT_NAMES[S[law.FAULT]])
            break
        if u == 0:
            m.brake()
        else:
            m.speed(u / 10000)
        if S[law.TICKS] % 2 == 0:               # 플로터에는 20ms마다
            print("목표:{} 기준:{:.1f} 위치:{:.1f} 출력:{:.0f}".format(
                tg, logic.q8_to_deg(S[law.REF]), logic.count_to_deg(S[law.POS]), u / 100))
        due = time.ticks_add(due, logic.TICK_MS)    # 정해진 시각에 맞춰 다음 주기를 시작한다
        wait = time.ticks_diff(due, time.ticks_ms())
        if wait > 0:
            time.sleep_ms(wait)
finally:
    m.deinit()
    enc.deinit()
