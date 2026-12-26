# smooth_servo.py — 보드의 /lib 폴더에 저장
"""최대 속도와 가속도를 지키며 움직이는 서보 (17.5절). servo.py가 필요하다."""
import time
from servo import Servo


class SmoothServo(Servo):
    """목표 각도까지 최대 속도(°/s)와 가속도(°/s²)를 지키며 움직인다 (17.5절)."""

    def __init__(self, pin_no, min_us=600, max_us=2400, max_angle=180,
                 speed=90, accel=180, start=None):
        super().__init__(pin_no, min_us, max_us, max_angle)
        self.speed = speed                  # 최대 속도 °/s
        self.accel = accel                  # 가속도 °/s²
        self.pos = start                    # 현재 각도 (모르면 None)
        self.target = start
        self.vel = 0.0                      # 현재 속도 °/s (부호 = 방향)
        self.last = time.ticks_ms()
        if start is not None:
            self.angle(start)

    def move_to(self, deg):
        self.target = min(max(deg, 0), self.max_angle)
        if self.pos is None:                # 처음에는 위치를 모르므로 바로 보낸다
            self.pos = self.target
            self.angle(self.pos)

    def busy(self):
        return self.pos is not None and (self.pos != self.target or self.vel != 0)

    def update(self):
        """반복문에서 20ms 정도마다 부른다. 움직이는 중이면 True."""
        now = time.ticks_ms()
        dt = time.ticks_diff(now, self.last) / 1000
        self.last = now
        if not self.busy() or dt <= 0:
            return False
        dt = min(dt, 0.1)                   # 오래 멈췄다 와도 한 번에 크게 뛰지 않게
        dist = self.target - self.pos
        direction = 1 if dist > 0 else -1
        # 지금 속도로 멈추는 데 필요한 거리 v²/2a보다 남은 거리가 짧으면 감속한다
        stop_dist = self.vel * self.vel / (2 * self.accel)
        if abs(dist) <= stop_dist or self.vel * direction < 0:
            want = 0
        else:
            want = direction * self.speed
        dv = self.accel * dt
        if self.vel < want:
            self.vel = min(self.vel + dv, want)
        else:
            self.vel = max(self.vel - dv, want)
        step = self.vel * dt
        if abs(step) >= abs(dist) or (self.vel == 0 and abs(dist) < 0.5):
            self.pos = self.target          # 목표에 닿았다
            self.vel = 0.0
        else:
            self.pos += step
            if self.vel == 0:               # 멈췄지만 아직 남았으면 다시 가속
                self.vel = direction * dv
        self.angle(self.pos)
        return True
