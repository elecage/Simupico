# motion.py — 관절 궤적과 집게 끝 위치 (44.2절). 보드와 PC에서 같은 파일을 쓴다
"""자세(pose)는 관절 4개의 각도 목록 [기저, 어깨, 팔꿈치, 집게]이다. 단위는 °.

  기저   : 정면이 0°, 왼쪽이 +
  어깨   : 위팔이 수평에서 위로 올라간 각도
  팔꿈치 : 아래팔이 수평에서 아래로 내려간 각도 (평행 링크형 팔은 아래팔 각도가 위팔과 따로 정해진다)
  집게   : 0°가 닫힘, 클수록 벌어짐

minjerk(tau)            : 0~1의 시간 비율 → 0~1의 이동 비율. 처음과 끝의 속도와 가속도가 0이다
duration(a, b, vmax)    : 모든 관절이 함께 도착하는 이동 시간
tip(pose, geom)         : 집게 끝의 (앞으로 거리 r, 높이 z) mm
check_path(a, b, geom)  : a → b 사이에서 집게 끝이 가장 낮아지는 높이
"""
import math

JOINTS = ("base", "shoulder", "elbow", "grip")
PEAK = 1.875                    # 최소 저크 궤적의 최고 속도 = 평균 속도 × 1.875
GEOM = {"h": 60.0, "l1": 80.0, "l2": 80.0, "l3": 45.0, "zmin": 10.0}    # mm. 키트에 맞게 잰다


def minjerk(tau):
    """최소 저크 궤적: s = 10τ³ − 15τ⁴ + 6τ⁵."""
    if tau <= 0:
        return 0.0
    if tau >= 1:
        return 1.0
    return tau * tau * tau * (10 - tau * (15 - 6 * tau))


def duration(a, b, vmax, t_min=0.3):
    """가장 많이 움직이는 관절의 최고 속도가 vmax(°/s)를 넘지 않는 이동 시간(초)."""
    d = 0.0
    for x, y in zip(a, b):
        d = max(d, abs(y - x))
    return max(t_min, PEAK * d / vmax)


def interp(a, b, s):
    return [x + (y - x) * s for x, y in zip(a, b)]


def tip(pose, geom=GEOM):
    """어깨와 팔꿈치 각도로 집게 끝의 위치를 구한다 (정기구학)."""
    sh = math.radians(pose[1])
    el = math.radians(pose[2])
    r = geom["l1"] * math.cos(sh) + geom["l2"] * math.cos(el) + geom["l3"]
    z = geom["h"] + geom["l1"] * math.sin(sh) - geom["l2"] * math.sin(el)
    return r, z


def check_path(a, b, geom=GEOM, n=20):
    """a에서 b로 모든 관절이 함께 움직일 때 집게 끝의 가장 낮은 높이(mm)."""
    low = 1e9
    for k in range(n + 1):
        low = min(low, tip(interp(a, b, k / n), geom)[1])
    return low


def clamp(pose, limits, fold=None):
    """관절마다 [최소, 최대] 범위 안으로 자른다.
    fold = [최소, 최대]: 어깨 + 팔꿈치 각도의 범위. 평행 링크 팔(부록 F)은 이 합이 정해진 값에 가까워지면
    링크가 한 줄로 서서 움직이지 못하므로, 팔꿈치(필요하면 어깨도)를 고쳐 범위 안에 둔다."""
    p = [min(max(v, lo), hi) for v, (lo, hi) in zip(pose, limits)]
    if fold:
        s = p[1] + p[2]
        t = min(max(s, fold[0]), fold[1])
        if t != s:
            p[2] = min(max(t - p[1], limits[2][0]), limits[2][1])
            p[1] = min(max(t - p[2], limits[1][0]), limits[1][1])
    return p
