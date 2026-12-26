# hangulfont.py — 보드의 /lib 폴더에 저장
"""플래시의 글꼴 파일(.hgf)에서 필요한 글자만 읽어 그리는 한글 글꼴 (14.7절).

글꼴 파일은 PC에서 tools/fonts/font2hgf_gui.py(창)나 font2hgf.py(명령줄)로 만든다.
  HGF1: ASCII 95자 + 한글 11,172자 전체. 글자 번호를 계산으로 바로 찾는다
  HGF2: 고른 글자만. 글자 코드 표를 이진 탐색으로 찾는다
글자를 그릴 때마다 파일에서 그 글자의 데이터만 읽으므로 RAM을 거의 쓰지 않는다.
"""
import framebuf


class HangulFont:
    def __init__(self, path, fmt=framebuf.MONO_VLSB):
        self.f = open(path, "rb")
        head = self.f.read(8)
        self.kind = head[:4]
        self.height = head[4]
        self.row_bytes = head[5]
        if self.kind == b"HGF1":
            self.hangul_width = head[6]
            self.widths = self.f.read(95)                 # ASCII 95자의 글자 폭
            self.data_start = 8 + 95
        elif self.kind == b"HGF2":
            n = int.from_bytes(self.f.read(2), "big")
            self.codes = self.f.read(2 * n)               # 글자 코드 표 (작은 순서)
            self.widths = self.f.read(n)
            self.count = n
            self.data_start = 10 + 3 * n
        else:
            raise ValueError("HGF 글꼴 파일이 아님")
        self.size = self.height * self.row_bytes          # 글자 하나의 바이트 수
        self.buf = bytearray(self.size)                   # 글자 하나를 읽어 둘 버퍼
        self.glyph = (self.buf, self.row_bytes * 8, self.height, framebuf.MONO_HLSB)
        # blit에 쓸 팔레트: 0번 = 투명하게 처리할 색, 1번 = 글자 색
        self.palette = framebuf.FrameBuffer(bytearray(4), 2, 1, fmt)

    def _find(self, code):
        """글자 코드 → (파일 안의 글자 번호, 글자 폭). 없는 글자는 None."""
        if self.kind == b"HGF1":
            if 0x20 <= code <= 0x7E:
                return code - 0x20, self.widths[code - 0x20]
            if 0xAC00 <= code <= 0xD7A3:
                return 95 + code - 0xAC00, self.hangul_width
            return None
        lo, hi = 0, self.count - 1                        # HGF2: 이진 탐색
        c = self.codes
        while lo <= hi:
            mid = (lo + hi) // 2
            v = c[2 * mid] << 8 | c[2 * mid + 1]
            if v == code:
                return mid, self.widths[mid]
            if v < code:
                lo = mid + 1
            else:
                hi = mid - 1
        return None

    def _index(self, code):
        """없는 글자는 '?'로, '?'도 없으면 None."""
        return self._find(code) or self._find(0x3F)

    def width(self, s):
        """문자열을 그렸을 때의 폭 (픽셀)."""
        w = 0
        for ch in s:
            r = self._index(ord(ch))
            if r:
                w += r[1]
        return w

    def text(self, fb, s, x, y, color=1):
        """fb의 (x, y)를 왼쪽 위로 하여 문자열을 그린다. 그린 뒤의 x를 돌려준다."""
        key = 1 if color == 0 else 0                      # 글자 색과 다른 값을 투명색으로
        self.palette.pixel(0, 0, key)
        self.palette.pixel(1, 0, color)
        for ch in s:
            r = self._index(ord(ch))
            if r is None:
                continue
            n, w = r
            self.f.seek(self.data_start + n * self.size)
            self.f.readinto(self.buf)
            fb.blit(self.glyph, x, y, key, self.palette)
            x += w
        return x
