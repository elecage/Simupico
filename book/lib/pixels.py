# pixels.py — 보드의 /lib 폴더에 저장
"""NeoPixel(WS2812B)에 밝기 제한, 감마 보정, HSV 색을 더한다 (16.3절)."""
from neopixel import NeoPixel

# 0~255 입력 → 감마 2.2로 보정한 0~255 (9.3절과 같은 원리)
GAMMA = bytes(round(255 * (i / 255) ** 2.2) for i in range(256))


def hsv(h, s=1.0, v=1.0):
    """색상 h(0~360°), 채도 s, 명도 v(0~1)를 (R, G, B) 0~255로 바꾼다."""
    h = (h % 360) / 60
    i = int(h)
    f = h - i
    p = v * (1 - s)
    q = v * (1 - s * f)
    t = v * (1 - s * (1 - f))
    r, g, b = ((v, t, p), (q, v, p), (p, v, t), (p, q, v), (t, p, v), (v, p, q))[i]
    return int(r * 255), int(g * 255), int(b * 255)


class Pixels:
    def __init__(self, pin, n, brightness=0.25):
        self.np = NeoPixel(pin, n)
        self.n = n
        self.brightness = brightness        # 전류를 줄이기 위한 최대 밝기 (0~1)

    def _conv(self, color):
        k = self.brightness
        return tuple(int(GAMMA[c] * k) for c in color)

    def __setitem__(self, i, color):
        self.np[i] = self._conv(color)

    def fill(self, color):
        self.np.fill(self._conv(color))

    def show(self):
        self.np.write()

    def off(self):
        self.np.fill((0, 0, 0))
        self.np.write()
