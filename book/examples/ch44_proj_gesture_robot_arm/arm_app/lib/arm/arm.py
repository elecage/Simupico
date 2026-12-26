# arm.py — 서보 4개로 된 로봇 팔 (44.2~44.3절). 17장의 servo.py가 필요하다
"""자세 단위로 움직인다. 모든 관절이 같은 시각에 출발해 같은 시각에 도착한다.

arm = Arm(cfg)                 : cfg["joints"] = {이름: [핀, 영점, 방향, 최소, 최대]}, cfg["vmax"], cfg["geom"]
arm.start()                    : 지난번 자세(/arm_pose.json)에서 한 관절씩 켠다 (17.7절)
arm.go(pose)                   : 이 자세로 간다. 범위 밖은 자르고, 길이 바닥에 닿으면 ValueError
arm.run(steps)                 : [(자세, 머무는 ms), ...]를 차례로
arm.follow(pose)               : 따라 하기 모드: 관절마다 속도를 제한하며 목표를 계속 바꾼다
arm.update()                   : 50Hz로 부른다 (start_timer()가 소프트 타이머로 부른다)
"""
from machine import Timer
import json
import time
from servo import Servo, load_cal                   # 17장
from arm.motion import JOINTS, minjerk, duration, interp, check_path, clamp

POSE_FILE = "/arm_pose.json"
TICK_MS = 20


class Arm:
    def __init__(self, cfg):
        self.cfg = cfg
        self.servos = []
        self.zero = []
        self.sign = []
        self.limits = []
        for name in JOINTS:
            pin, zero, sign, lo, hi = cfg["joints"][name]
            self.servos.append(Servo(pin, *load_cal(name)))
            self.zero.append(zero)
            self.sign.append(sign)
            self.limits.append((lo, hi))
        self.fold = cfg.get("fold")         # 어깨 + 팔꿈치 범위 (부록 F)
        self.pos = None                     # 지금 관절 각도 (자세)
        self.plan = None                    # (출발 자세, 도착 자세, 출발 시각 ms, 걸리는 ms)
        self.steps = []                     # 남은 (자세, 머무는 ms)
        self.hold_until = None
        self.track = None                   # 따라 하기 목표
        self.timer = None
        self.saved = None
        self.last_tick = None
        self.gap_max = 0                    # update() 호출 사이의 가장 긴 간격 (ms)

    # ---- 서보 출력 ------------------------------------------------------------
    def _write(self, pose):
        for sv, z, sg, v in zip(self.servos, self.zero, self.sign, pose):
            sv.angle(z + sg * v)            # 자세 각도 → 서보 각도
        self.pos = pose

    def start(self, gap_ms=300):
        try:
            with open(POSE_FILE) as f:
                pose = json.load(f)
        except (OSError, ValueError):
            pose = list(self.cfg["poses"]["home"])
        pose = clamp(pose, self.limits, self.fold)
        self.pos = list(pose)
        for i, sv in enumerate(self.servos):            # 한 관절씩 켜서 기동 전류가 겹치지 않게
            sv.angle(self.zero[i] + self.sign[i] * pose[i])
            time.sleep_ms(gap_ms)
        self.saved = list(pose)

    def start_timer(self):
        self.timer = Timer(period=TICK_MS, callback=lambda t: self.update())    # 소프트 타이머

    # ---- 명령 ----------------------------------------------------------------
    def check(self, a, b):
        """a → b 길에서 집게 끝이 바닥 높이(zmin)보다 낮아지면 ValueError."""
        low = check_path(a, b, self.cfg["geom"])
        if low < self.cfg["geom"]["zmin"]:
            raise ValueError("집게 끝이 바닥에 닿는 길 ({:.0f}mm)".format(low))

    def go(self, pose, vmax=None):
        """모든 관절이 함께 도착하도록 계획한다."""
        pose = clamp(pose, self.limits, self.fold)
        self.check(self.pos, pose)
        self.steps = []
        self.hold_until = None
        self._plan(pose, vmax)

    def _plan(self, pose, vmax=None):
        t = duration(self.pos, pose, vmax or self.cfg["vmax"])
        self.track = None
        self.plan = (list(self.pos), pose, time.ticks_ms(), int(t * 1000))    # 한 번에 바꾼다

    def run(self, steps):
        """steps = [(자세, 머무는 ms), ...]. 길 전체를 먼저 검사하고 시작한다."""
        steps = [(clamp(p, self.limits, self.fold), h) for p, h in steps]
        a = self.pos
        for p, h in steps:
            self.check(a, p)
            a = p
        self.steps = steps
        self.hold_until = None
        self._next()

    def _next(self):
        if self.steps:
            pose, hold = self.steps.pop(0)
            self._plan(pose)
            self.hold_until = hold

    def stop(self):
        self.steps = []
        self.hold_until = None
        self.plan = None
        self.track = None

    def busy(self):
        return self.plan is not None or bool(self.steps) or self.hold_until is not None

    def follow(self, pose):
        """따라 하기 목표. update()가 관절마다 vmax를 넘지 않게 다가간다."""
        self.plan = None
        self.steps = []
        self.hold_until = None
        self.track = clamp(pose, self.limits, self.fold)

    # ---- 50Hz ----------------------------------------------------------------
    def update(self):
        now = time.ticks_ms()
        if self.last_tick is not None:
            self.gap_max = max(self.gap_max, time.ticks_diff(now, self.last_tick))
        self.last_tick = now
        p = self.plan
        if p is not None:
            a, b, t0, T = p
            tau = time.ticks_diff(now, t0) / T
            self._write(interp(a, b, minjerk(tau)))
            if tau >= 1:
                self.plan = None
                if self.hold_until is not None:
                    self.hold_until = time.ticks_add(now, self.hold_until)
        elif self.hold_until is not None:
            if time.ticks_diff(now, self.hold_until) >= 0:
                self.hold_until = None
                self._next()
        elif self.track is not None:
            step = self.cfg["vmax"] * TICK_MS / 1000
            pose = [x + min(max(t - x, -step), step) for x, t in zip(self.pos, self.track)]
            self._write(pose)

    def save(self):
        """멈춰 있을 때 자세를 저장한다. 바뀌었을 때만 쓴다 (플래시 수명, 23장)."""
        if self.busy() or self.track is not None:
            return False
        pose = [round(v) for v in self.pos]
        if pose == self.saved:
            return False
        with open(POSE_FILE, "w") as f:
            json.dump(pose, f)
        self.saved = pose
        return True

    def relax(self):
        if self.timer:
            self.timer.deinit()
        for sv in self.servos:
            sv.relax()
