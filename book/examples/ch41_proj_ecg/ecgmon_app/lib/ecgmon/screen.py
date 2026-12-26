# ecgmon/screen.py — OLED: 위쪽 글자(심박, 상태), 아래쪽 심전도 파형 (병원 모니터처럼 왼쪽→오른쪽으로 쓸며 그린다)

TOP = 18                                        # 파형 영역의 맨 위 y
H = 64 - TOP
MID = TOP + H * 2 // 3                         # 기준선: R파는 위로 크고 아래로는 작으므로 아래쪽에
DECIM = 5                                       # 샘플 5개를 화면 1칸으로: 250Hz → 50칸/초, 한 화면 약 2.6초
GAP = 6                                         # 지금 그리는 곳 앞의 빈칸 (새 파형과 옛 파형의 경계)


class Screen:
    def __init__(self, oled, font):
        self.oled = oled
        self.font = font
        self.x = 0
        self.last_y = MID
        self.peak = 200.0                       # 최근 파형의 최대 크기 (자동 배율)
        self.head = None

    def header(self, bpm, status):
        """글자는 바뀌었을 때만 다시 그린다."""
        h = (bpm, status)
        if h == self.head:
            return
        self.head = h
        o = self.oled
        o.fill_rect(0, 0, 128, TOP, 0)
        self.font.text(o, "{} bpm".format(bpm) if bpm else "-- bpm", 0, 2)
        if status:
            self.font.text(o, status, 128 - self.font.width(status), 2)

    def wave(self, samples):
        """거른 샘플을 DECIM개씩 묶어 그린다. 묶음에서 0에서 가장 먼 값을 쓴다 (평균하면 좁은 R파가 낮아진다)."""
        o = self.oled
        for i in range(0, len(samples) - DECIM + 1, DECIM):
            v = 0
            for k in range(i, i + DECIM):
                if abs(samples[k]) > abs(v):
                    v = samples[k]
            self.peak = max(abs(v), self.peak * 0.995)      # 큰 값에는 바로, 작아지면 천천히 따라간다
            y = MID - int(v * (MID - TOP - 2) / self.peak)
            y = min(63, max(TOP, y))
            x = self.x
            o.fill_rect(x, TOP, GAP if x + GAP <= 128 else 128 - x, H, 0)
            if x > 0:
                o.line(x - 1, self.last_y, x, y, 1)
            self.last_y = y
            self.x = (x + 1) % 128

    def message(self, text):
        """파형 대신 안내 글자 (전극이 떨어졌을 때)."""
        o = self.oled
        o.fill_rect(0, TOP, 128, H, 0)
        self.font.text(o, text, (128 - self.font.width(text)) // 2, MID - 6)
        self.x = 0

    def show(self):
        self.oled.show()
