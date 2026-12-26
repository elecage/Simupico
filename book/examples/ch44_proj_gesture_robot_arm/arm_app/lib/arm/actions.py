# actions.py — 제스처 하나에 해당하는 팔의 동작 (44.3절). 보드와 PC에서 같은 파일을 쓴다
"""steps(action, pos, poses) → [(자세, 머무는 ms), ...]

  "home" : 원위치
  "grip" : 집게가 열려 있으면 앞에서 집어 몸 쪽으로 든다. 닫혀 있으면 앞에 내려놓고 원위치로
  "wave" : 기저를 좌우로 두 번 흔들고 원위치로
poses: settings.json의 자세 표. 집게 값은 동작마다 바꿔 끼운다.
"""
ACTIONS = ("home", "grip", "wave")
NAMES = {"home": "원위치", "grip": "집기·놓기", "wave": "인사", "rest": "정지"}


def _with_grip(pose, g):
    p = list(pose)
    p[3] = g
    return p


def steps(action, pos, poses):
    opened, closed = poses["grip_open"], poses["grip_closed"]
    if action == "home":
        return [(_with_grip(poses["home"], pos[3]), 0)]
    if action == "grip":
        if pos[3] > (opened + closed) / 2:          # 열려 있다: 집는다
            return [(_with_grip(poses["over"], opened), 0),
                    (_with_grip(poses["pick"], opened), 0),
                    (_with_grip(poses["pick"], closed), 300),
                    (_with_grip(poses["carry"], closed), 0)]
        return [(_with_grip(poses["over"], closed), 0),     # 닫혀 있다: 내려놓는다
                (_with_grip(poses["pick"], closed), 0),
                (_with_grip(poses["pick"], opened), 300),
                (_with_grip(poses["over"], opened), 0),
                (_with_grip(poses["home"], opened), 0)]
    if action == "wave":
        g = pos[3]
        left = _with_grip(poses["wave_l"], g)
        right = _with_grip(poses["wave_r"], g)
        return [(left, 0), (right, 0), (left, 0), (right, 0), (_with_grip(poses["home"], g), 0)]
    raise ValueError("모르는 동작: " + action)
