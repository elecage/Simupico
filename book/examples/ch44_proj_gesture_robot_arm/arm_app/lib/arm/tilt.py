# tilt.py — 손의 기울기를 재서 팔의 목표 자세로 바꾼다 (44.5절). 보드와 PC에서 같은 파일을 쓴다
"""Tilt(alpha, fs)          : 상보 필터. 샘플마다 update(ax, ay, az, gx, gy)를 부르면 roll, pitch(°)가 바뀐다
   accel_angles(ax, ay, az) : 가속도만으로 구한 기울기 (움직이는 동안에는 틀린다)
   to_pose(roll, pitch, base_pose, cfg) : 기울기 → 팔의 자세 (데드 밴드, 배율, 범위)

축은 30장의 쥐는 방법(브레드보드를 손바닥 위에 수평으로, USB 케이블이 몸 쪽)을 기준으로 한다.
  roll  : 오른쪽으로 기울이면 +   (x축 둘레, 자이로 gx)
  pitch : 앞쪽을 숙이면 +         (y축 둘레, 자이로 gy)
보드를 다르게 쥐면 부호가 바뀐다. 기울여 보며 cfg의 부호를 맞춘다.
"""
import math


def accel_angles(ax, ay, az):
    """중력 방향으로 구한 (roll, pitch) °. 손이 가속하면 그 가속도가 섞인다."""
    roll = math.degrees(math.atan2(ay, az))
    pitch = math.degrees(math.atan2(-ax, math.sqrt(ay * ay + az * az)))
    return roll, pitch


class Tilt:
    def __init__(self, alpha=0.98, fs=100):
        self.alpha = alpha                  # 자이로를 믿는 비율. 시정수 ≈ (1/fs) × alpha / (1 − alpha)
        self.dt = 1 / fs
        self.roll = None
        self.pitch = None

    def update(self, ax, ay, az, gx, gy):
        """가속도(g)와 각속도(°/s) 한 샘플."""
        r_acc, p_acc = accel_angles(ax, ay, az)
        if self.roll is None:               # 처음에는 가속도로 시작한다
            self.roll, self.pitch = r_acc, p_acc
            return
        a = self.alpha
        self.roll = a * (self.roll + gx * self.dt) + (1 - a) * r_acc
        self.pitch = a * (self.pitch + gy * self.dt) + (1 - a) * p_acc


def _shape(x, dead, gain):
    """데드 밴드 안은 0, 밖은 넘은 만큼에 배율을 곱한다."""
    if abs(x) <= dead:
        return 0.0
    return gain * (x - dead if x > 0 else x + dead)


def to_pose(roll, pitch, base_pose, cfg):
    """roll → 기저, pitch → 어깨. 나머지 관절은 base_pose 그대로."""
    pose = list(base_pose)
    pose[0] = base_pose[0] + cfg["roll_sign"] * _shape(roll, cfg["dead"], cfg["gain"])
    pose[1] = base_pose[1] + cfg["pitch_sign"] * _shape(pitch, cfg["dead"], cfg["gain"])
    return pose
