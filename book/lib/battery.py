# battery.py — 보드의 /lib 폴더에 저장. percent()는 PC에서도 쓴다
"""리튬 이온·리튬 폴리머 1셀 배터리의 전압과 남은 양 (42장).

bat = Battery(28, ratio=2.0)      # 분압 회로가 연결된 ADC 핀과 분압비
v = bat.volts()                   # 배터리 전압 (V)
p = percent(v)                    # 대략적인 남은 양 (%)
"""

# 쉬고 있는 배터리의 전압과 남은 양의 대략적인 관계 (1셀, 상온).
# 제품, 온도, 부하 전류, 노화에 따라 다르다. 정확히 알려면 연료 게이지 IC를 쓴다 (42.4절)
TABLE = ((4.20, 100), (4.10, 90), (4.00, 80), (3.90, 65), (3.80, 50),
         (3.70, 30), (3.60, 15), (3.50, 5), (3.30, 0))


def percent(v):
    """전압 → 남은 양(%). 표의 두 점 사이는 직선으로 잇는다."""
    if v >= TABLE[0][0]:
        return 100
    for (v1, p1), (v2, p2) in zip(TABLE, TABLE[1:]):
        if v >= v2:
            return round(p2 + (p1 - p2) * (v - v2) / (v1 - v2))
    return 0


class Battery:
    def __init__(self, pin, ratio=2.0, vref=3.3, n=16):
        from machine import ADC
        self.adc = ADC(pin)
        self.ratio = ratio                  # (위 저항 + 아래 저항) ÷ 아래 저항
        self.vref = vref
        self.n = n

    def volts(self):
        self.adc.read_u16()                 # 첫 값은 버린다 (채널을 바꾼 직후의 값)
        s = 0
        for _ in range(self.n):
            s += self.adc.read_u16()
        return s / self.n / 65535 * self.vref * self.ratio
