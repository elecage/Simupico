# line/tracker.py — 벨트 위의 부품을 위치로 추적하고 배출을 정한다 (48.4절). PC에서 시험한다
"""모든 위치는 벨트 주행 거리계 p [mm] (belt.pos_mm()). 부품은 벨트와 함께 움직이므로,
S1에서 앞 끝을 본 순간의 p(start)만 알면 지금 앞 끝의 자리는 x = x_s1 + (p - start)이다.

t = Tracker(cfg)
ev = t.edge(sensor, blocked, p)     # 센서 에지 → 보고할 사건 목록
ids = t.due(p, v)                   # 지금 배출기를 움직여야 할 부품 번호들
ids = t.take_missed()               # 메인이 늦어 배출 위치를 지나쳐 버린 부품 번호들
ev = t.expire(p)                    # 와야 할 곳에 오지 않은 부품
"""


class Tracker:
    def __init__(self, cfg):
        self.c = cfg
        self.items = []                 # 벨트 위의 부품 (dict)
        self.next_id = 1
        self.s1_start = None
        self.count = {"good": 0, "rejected": 0, "bad_passed": 0, "lost": 0, "unknown": 0}
        self.missed = []

    def _lead_x(self, it, p):
        return self.c["x_s1"] + (p - it["start"])

    def _match(self, x_sensor, p, flag):
        """센서 x_sensor에 앞 끝이 막 닿았을 부품 중 가장 가까운 것. (부품, 차이 mm)"""
        best, err = None, None
        for it in self.items:
            if it.get(flag):
                continue
            e = self._lead_x(it, p) - x_sensor          # +: 계산보다 늦게 왔다 (부품이 벨트 위에서 뒤로 밀렸다)
            if abs(e) <= self.c["match_mm"] and (best is None or abs(e) < abs(err)):
                best, err = it, e
        return best, err

    def edge(self, sensor, blocked, p):
        c = self.c
        ev = []
        if sensor == 0:                                 # S1: 길이를 잰다
            if blocked:
                self.s1_start = p
            elif self.s1_start is not None:
                length = p - self.s1_start
                if length >= 5:                         # 그보다 짧으면 잡음
                    lo, hi = c["good_len"]
                    it = {"id": self.next_id, "start": self.s1_start, "len": round(length, 1),
                          "good": lo <= length <= hi}
                    self.next_id += 1
                    self.items.append(it)
                    ev.append({"ev": "s1", "id": it["id"], "pos": round(self.s1_start, 2),
                               "len": it["len"], "good": it["good"]})
                self.s1_start = None
        elif blocked:                                   # S2, S3: 앞 끝이 닿은 순간만 본다
            x = c["x_s2"] if sensor == 1 else c["x_s3"]
            flag = "s2" if sensor == 1 else "s3"
            it, err = self._match(x, p, flag)
            if it is None:
                self.count["unknown"] += 1
                ev.append({"ev": flag, "id": None, "pos": round(p, 2)})
                return ev
            it[flag] = True
            it["start"] += err                          # 실제 위치로 다시 맞춘다
            ev.append({"ev": flag, "id": it["id"], "pos": round(p, 2), "late": round(err, 2)})
            if sensor == 2:
                if it["good"]:
                    self.count["good"] += 1
                else:
                    self.count["bad_passed"] += 1
                    ev.append({"ev": "bad_passed", "id": it["id"], "pos": round(p, 2)})
                self.items.remove(it)
        return ev

    def due(self, p, v):
        """불량품의 가운데가 배출기 앞 (팔이 나가는 동안 움직일 거리)에 오면 배출한다."""
        c = self.c
        lead = v * c["push_ms"] / 1000
        out = []
        for it in self.items:
            if it["good"] or it.get("pushed"):
                continue
            centre = self._lead_x(it, p) - it["len"] / 2
            if centre > c["x_push"] + it["len"] / 2:
                # 메인 루프가 늦어(MQTT 다시 연결 등) 이미 지나쳤다. 지금 팔을 내밀면 다른 부품을 민다
                it["pushed"] = "missed"
                self.missed.append(it["id"])
            elif centre >= c["x_push"] - lead:
                it["pushed"] = True
                out.append(it["id"])
        return out

    def take_missed(self):
        m = self.missed
        self.missed = []
        return m

    def expire(self, p):
        """S3를 match_mm 넘게 지났어야 할 부품을 정리한다. 배출한 불량품은 여기서 '배출됨'이 된다."""
        c = self.c
        ev = []
        for it in list(self.items):
            if self._lead_x(it, p) <= c["x_s3"] + c["match_mm"]:
                continue
            self.items.remove(it)
            if it.get("pushed") is True:
                self.count["rejected"] += 1
                ev.append({"ev": "rejected", "id": it["id"]})
            else:
                self.count["lost"] += 1
                ev.append({"ev": "lost", "id": it["id"], "s2": bool(it.get("s2"))})
        return ev
