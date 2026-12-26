# envmon/logic.py — 하드웨어와 관계없는 판단 (PC에서 시험한다)
import math


def dew_point(t, rh):
    """이슬점(°C). 마그누스 식 (16장)."""
    g = math.log(max(rh, 0.1) / 100) + 17.62 * t / (243.12 + t)
    return 243.12 * g / (17.62 - g)


def discomfort_index(t, rh):
    """불쾌지수 (기상청 식, 16장)."""
    return 1.8 * t - 0.55 * (1 - rh / 100) * (1.8 * t - 26) + 32


def comfort_text(di):
    if di < 68:
        return "쾌적"
    if di < 75:
        return "보통"
    if di < 80:
        return "불쾌"
    return "매우 불쾌"


def light_percent(raw_u16, dark=2000, bright=60000):
    """조도 센서의 ADC 값을 0~100%로. dark, bright는 설치 장소에서 잰 값 (10장)."""
    p = (raw_u16 - dark) * 100 // (bright - dark)
    return max(0, min(100, p))


class Alarm:
    """습도가 high 이상이면 켜고 high - band 이하가 되어야 끈다 (37장의 히스테리시스)."""

    def __init__(self, high, band):
        self.high = high
        self.band = band
        self.on = False

    def update(self, x):
        if not self.on and x >= self.high:
            self.on = True
        elif self.on and x <= self.high - self.band:
            self.on = False
        return self.on
