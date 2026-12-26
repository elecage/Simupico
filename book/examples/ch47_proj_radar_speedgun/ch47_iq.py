# ch47_iq.py — I/Q로 방향을 구별한다. 거울상(반대쪽 같은 속도의 봉우리)이 얼마나 남는지 본다 (47.3절)
# 배선은 ch47_real.py와 같다. 레이더 앞에서 손을 앞뒤로 움직인다
import array
import json
import time
from speed.iqadc import IqAdc
from speed.doppler import Doppler

SKEW = False                    # True: Q 채널의 샘플 시각 차이를 보정한다
CAL = False                     # True: ch47_calib.py가 저장한 이득과 위상 차이로 보정한다
RATE, PAIRS, NFFT = 64000, 2048, 2048          # 64ms 전체를 FFT 하나로: 칸 0.1m/s (손의 느린 움직임용)

adc = IqAdc()
buf = array.array("H", bytes(4 * PAIRS))
d = Doppler(NFFT, RATE // 2, vmin=0.3, skew=SKEW)
if CAL:
    c = json.load(open("/iq_cal.json"))
    d.set_cal(c["gain"], c["phase"])
while True:
    adc.start(buf, RATE)
    while adc.busy():
        pass
    adc.stop()
    peaks = d.frame(buf, 0, most=8)
    if peaks:
        v, s = peaks[0]
        mirror = [x for x in peaks[1:] if abs(x[0] + v) < 2 * d.mps]   # 반대 부호, 같은 크기의 속도
        img = s - mirror[0][1] if mirror else None
        print("{:+6.2f}m/s {} {:4.1f}dB, 거울상 {}".format(
            v, "다가옴" if v > 0 else "멀어짐", s, "{:4.1f}dB 아래".format(img) if img is not None else "없음"))
    time.sleep_ms(300)
