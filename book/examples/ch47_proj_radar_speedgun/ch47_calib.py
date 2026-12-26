# ch47_calib.py — I/Q 채널의 이득과 위상 차이를 재서 /iq_cal.json에 저장한다 (47.3절)
# 레이더 앞 0.5~1m에서 손을 3초 동안 앞뒤로 계속 움직이며 실행한다 (0.3m/s보다 빠르게, 멈추지 말고)
import array
import json
import math
from speed.iqadc import IqAdc
from speed import imbalance

RATE, PAIRS = 64000, 8192
adc = IqAdc()
buf = array.array("H", bytes(4 * PAIRS))
gs, ps = [], []
for k in range(12):                             # 0.26초씩 12번 (약 3초)
    adc.start(buf, RATE)
    while adc.busy():
        pass
    adc.stop()
    r = imbalance.estimate(buf, 0, PAIRS)
    if r is None:
        print(k, ": 신호 없음 (전원과 배선 확인)")
        continue
    g, ph = r
    gs.append(g)
    ps.append(ph)
    print("{:2d}: 이득 {:.3f}, 위상 {:+.1f}°".format(k, g, math.degrees(ph)))
if len(gs) < 6:
    raise SystemExit("잰 횟수가 모자란다. 손을 레이더 앞에서 계속 움직이며 다시 실행한다")
gs.sort()
ps.sort()
cal = {"gain": gs[len(gs) // 2], "phase": ps[len(ps) // 2]}     # 중앙값
with open("/iq_cal.json", "w") as f:                            # with: 파일을 닫아야 플래시에 남는다
    json.dump(cal, f)
print("저장:", cal)
