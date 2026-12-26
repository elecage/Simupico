# speed/launch.py — 빛 게이트 두 면의 시각과 높이로 속도와 발사각을 계산한다 (47.5절)
"""times: 빔마다 처음 가려진 시각 [µs] (0 = 가려지지 않음). 앞 면 nA개, 뒤 면 nB개. PC에서 시험한다.

빔 k의 높이 = h0 + k × pitch. 그 면에서 처음 가려진 빔부터 2ms 안에 가려진 빔들의 높이 평균을
그 면을 지난 높이로 본다(뒤따라온 클럽이나 그물에서 튀어나온 공은 뺀다).
"""
import math


def _plane(ts, h0, pitch, diff, win=2000):
    hit = [(t, k) for k, t in enumerate(ts) if t]
    if not hit:
        return None, None
    t0 = hit[0][0]
    for t, _ in hit:                    # 가장 이른 시각 (ticks가 한 바퀴 돌아도 맞도록 diff로 비교)
        if diff(t0, t) < 0:
            t0 = t
    ks = [k for t, k in hit if diff(t0, t) < win]
    return t0, sum(h0 + k * pitch for k in ks) / len(ks)


def compute(times, n_a, d=0.30, h0=0.02, pitch=0.025, diff=None, dt_max=0.1):
    """diff(a, b): b − a [µs] (보드에서는 time.ticks_diff, PC에서는 빼기).
    dt_max: 두 면 사이 시간의 상한 [s]. 0.1초 = 3m/s보다 느리면 다른 물체로 본다."""
    if diff is None:
        diff = lambda a, b: b - a          # noqa: E731
    ta, ha = _plane(times[:n_a], h0, pitch, diff)
    tb, hb = _plane(times[n_a:], h0, pitch, diff)
    if ta is None or tb is None:
        return None
    dt = diff(ta, tb) * 1e-6
    if not 0.0002 < dt < dt_max:        # 범위 밖이면 다른 물체나 잘못된 순서
        return None
    ang = math.atan2(hb - ha, d)
    return {"speed": d / math.cos(ang) / dt, "angle": math.degrees(ang), "dt_ms": dt * 1000,
            "h_a": ha, "h_b": hb}


def radar_speed(v_r, gate, back=1.5, x_a=0.30, d=0.30, h_r=0.04):
    """레이더는 시선 방향의 속도 v_r만 잰다. 공의 진행 방향(발사각)과 레이더에서 공을 보는 방향(올려본 각)의
    차이 α만큼 줄어 보이므로 v_r / cos α로 되돌린다. 올려본 각은 뒤 면을 지난 높이로 잡는다.
    back: 티에서 레이더까지 거리, x_a: 티에서 앞 면까지, h_r: 레이더 중심 높이 [m]."""
    elev = math.atan2(gate["h_b"] - h_r, back + x_a + d)
    return v_r / math.cos(math.radians(gate["angle"]) - elev)
