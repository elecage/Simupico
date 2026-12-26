# ch44_sync.py — 모든 관절이 함께 출발해 함께 도착한다. 움직이기 전에 집게 끝의 길을 검사한다
# arm_app/lib/arm 폴더를 보드의 /lib/arm에 저장한 뒤 실행한다
import time
from arm.arm import Arm
from arm.config import DEFAULTS
from arm.motion import tip, check_path

arm = Arm(DEFAULTS)
arm.start()
P = DEFAULTS["poses"]
for name in ("home", "carry", "reach", "home"):
    pose = P[name]
    r, z = tip(pose)
    print("→ {:6s} 집게 끝 {:.0f}mm 앞, {:.0f}mm 높이, 길의 가장 낮은 곳 {:.0f}mm".format(
        name, r, z, check_path(arm.pos, pose)))
    arm.go(pose)                                # 길이 바닥(zmin)에 닿으면 ValueError
    t0 = time.ticks_ms()
    while arm.busy():
        arm.update()
        time.sleep_ms(20)
    print("   도착 {}ms".format(time.ticks_diff(time.ticks_ms(), t0)))
    time.sleep(1)
try:
    arm.go([0, 5, 60, 40])                      # 앞으로 숙이며 아래팔을 내린다: 바닥 아래
except ValueError as e:
    print("거절:", e)
arm.save()
arm.relax()
