# pid.py — 보드의 /lib 폴더에 저장
"""PID 제어기 (18.10절). 출력 제한과 적분 누적 방지(안티 와인드업)를 포함한다."""


class PID:
    def __init__(self, kp, ki=0.0, kd=0.0, out_min=-1.0, out_max=1.0):
        self.kp, self.ki, self.kd = kp, ki, kd
        self.out_min, self.out_max = out_min, out_max
        self.integral = 0.0
        self.prev_meas = None

    def reset(self):
        self.integral = 0.0
        self.prev_meas = None

    def update(self, target, measured, dt):
        """dt초 동안의 제어 출력을 계산한다."""
        error = target - measured
        p = self.kp * error
        # D: 오차 대신 측정값의 변화로 계산한다. 목표가 바뀌는 순간 출력이 튀지 않는다
        d = 0.0
        if self.prev_meas is not None and dt > 0:
            d = -self.kd * (measured - self.prev_meas) / dt
        self.prev_meas = measured
        # I: 출력이 한계에 걸려 있는 동안에는 더 쌓지 않는다 (안티 와인드업)
        new_integral = self.integral + self.ki * error * dt
        out = p + new_integral + d
        if self.out_min < out < self.out_max:
            self.integral = new_integral
        else:
            out = max(self.out_min, min(self.out_max, p + self.integral + d))
        return out
