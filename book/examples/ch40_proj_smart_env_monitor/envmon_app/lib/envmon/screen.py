# envmon/screen.py — OLED 화면 세 쪽: 측정값, 쾌적도, 장치 상태
# galmuri11.hgf(HGF1)에는 ASCII와 한글만 있으므로 °C 대신 C로 쓴다 (14장)

PAGES = 3


class Screen:
    def __init__(self, oled, font):
        self.oled = oled
        self.font = font
        self.page = 0
        self.dirty = True

    def next(self):
        self.page = (self.page + 1) % PAGES
        self.dirty = True

    def draw(self, st):
        """st: 앱의 상태 dict. 바뀐 것이 있을 때만 그린다 (I2C로 1KB를 보내는 데 시간이 든다)."""
        if not self.dirty:
            return
        o, f = self.oled, self.font
        o.fill(0)
        if self.page == 0:
            if st["t"] is None:
                f.text(o, "센서 오류", 0, 8)
                f.text(o, "연속 {}회".format(st["sensor_errors"]), 0, 32)
            else:
                f.text(o, "온도 {:.1f}C".format(st["t"]), 0, 4)
                f.text(o, "습도 {:.0f}%".format(st["rh"]), 0, 24)
                f.text(o, "밝기 {}%".format(st["light"]), 0, 44)
        elif self.page == 1:
            if st["t"] is not None:
                f.text(o, "불쾌지수 {:.0f}".format(st["di"]), 0, 4)
                f.text(o, st["comfort"], 0, 24)
                f.text(o, "이슬점 {:.1f}C".format(st["dew"]), 0, 44)
        else:
            f.text(o, "Wi-Fi " + ("연결" if st["wifi"] else "끊김"), 0, 4)
            f.text(o, "MQTT " + ("연결" if st["mqtt"] else "끊김"), 0, 24)
            f.text(o, "가동 {}분".format(st["uptime_min"]), 0, 44)
        if st["alarm"]:
            o.fill_rect(120, 0, 8, 8, 1)        # 오른쪽 위 점: 환기 경보
        o.show()
        self.dirty = False
