# speed/tracker.py — 프레임마다 찾은 봉우리에서 공을 골라낸다 (47.4절)
"""frames: [(시각 [s], [(속도 [m/s](+ 다가옴), 신호 대 잡음비 [dB]), …])]. PC에서 시험한다.

simple(frames)          : 기본 예제. 프레임마다 가장 센 봉우리만 보고, 그중 가장 빠른 값
track(frames, want=-1)  : 개선 예제. 봉우리들을 프레임끼리 이어 궤적을 만들고, 그중 공을 고른다
"""


def simple(frames):
    best = None
    for t, peaks in frames:
        if peaks and (best is None or abs(peaks[0][0]) > abs(best[1])):
            best = (t, peaks[0][0])
    return None if best is None else {"speed": abs(best[1]), "dir": 1 if best[1] > 0 else -1, "t": best[0]}


def track(frames, want=-1, snr_db=12.0, dv=3.0, min_frames=3, keep=False):
    """want: +1 다가오는 공, -1 멀어지는 공, 0 둘 다.
    봉우리를 앞 프레임에서 끝난 궤적 중 속도가 dv 안인 것에 잇는다. 이을 곳이 없으면 새 궤적.
    min_frames 이상 이어진 궤적 중 가장 빠른 것을 공으로 보고, 공의 속도는 첫 3프레임의 중앙값이다.
    keep=True이면 고른 궤적의 점 [(시각, 속도, 신호 대 잡음비)]도 'path'로 돌려준다 (그림용)."""
    live, done = [], []
    for t, peaks in frames:
        nxt = []
        for v, s in peaks:
            if s < snr_db or (want and v * want <= 0):
                continue
            best = None
            for tr in live:
                if abs(v - tr[-1][1]) <= dv and (best is None or abs(v - tr[-1][1]) < abs(v - best[-1][1])):
                    best = tr
            if best is not None:
                live.remove(best)
                best.append((t, v, s))
                nxt.append(best)
            else:
                nxt.append([(t, v, s)])
        done += live                    # 이번 프레임에서 이어지지 않은 궤적은 끝났다
        live = nxt
    done += live
    good = [tr for tr in done if len(tr) >= min_frames]
    if not good:
        return None
    best = max(good, key=lambda tr: sorted(abs(x[1]) for x in tr)[len(tr) // 2])
    head = sorted(abs(x[1]) for x in best[:3])
    r = {"speed": head[len(head) // 2], "dir": 1 if best[0][1] > 0 else -1, "t": best[0][0],
         "frames": len(best), "tracks": len(good)}
    if keep:
        r["path"] = best
    return r
