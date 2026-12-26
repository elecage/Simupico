# johab.py — 보드의 /lib 폴더에 저장
"""8×4×4 조합형 한글 글꼴 (14.9절).

초성 19자 × 8벌, 중성 21자 × 4벌, 종성 27자 × 4벌의 자모 344개(11,008바이트)만으로
한글 11,172자를 모두 그린다. 자모 데이터는 tools/fonts/make_johab.py로 만든다.
"""
import framebuf

# 중성 번호: ㅏ0 ㅐ1 ㅑ2 ㅒ3 ㅓ4 ㅔ5 ㅕ6 ㅖ7 ㅗ8 ㅘ9 ㅙ10 ㅚ11 ㅛ12 ㅜ13 ㅝ14 ㅞ15 ㅟ16 ㅠ17 ㅡ18 ㅢ19 ㅣ20
# 초성의 벌 — 받침이 없을 때 (중성 번호로 고른다)
CHO_SET = bytes([0, 0, 0, 0, 0, 0, 0, 0, 1, 3, 3, 3, 1, 2, 4, 4, 4, 2, 1, 3, 0])
# 초성의 벌 — 받침이 있을 때
CHO_SET_JONG = bytes([5, 5, 5, 5, 5, 5, 5, 5, 6, 7, 7, 7, 6, 6, 7, 7, 7, 6, 6, 7, 5])
# 종성의 벌 (중성 번호로 고른다)
JONG_SET = bytes([0, 2, 0, 2, 1, 2, 1, 2, 3, 0, 2, 1, 3, 3, 1, 2, 1, 3, 3, 1, 1])

JUNG_BASE = 8 * 19             # 자모 번호: 초성 152개 다음이 중성
JONG_BASE = JUNG_BASE + 4 * 21  # 중성 84개 다음이 종성


class JohabFont:
    width = 16
    height = 16

    def __init__(self, path, fmt=framebuf.MONO_VLSB):
        with open(path, "rb") as f:
            self.jamo = f.read()                  # 11,008바이트를 RAM에 올린다
        self.buf = bytearray(32)                  # 합친 글자 하나 (16×16)
        self.glyph = (self.buf, 16, 16, framebuf.MONO_HLSB)
        self.palette = framebuf.FrameBuffer(bytearray(4), 2, 1, fmt)

    def compose(self, code):
        """한글 음절 코드 → self.buf에 초성·중성·종성을 겹쳐 그린다."""
        n = code - 0xAC00
        cho, jung, jong = n // 588, (n % 588) // 28, n % 28
        # 1) 각 자모의 벌을 고른다
        if jong:
            cho_set = CHO_SET_JONG[jung]
        else:
            cho_set = CHO_SET[jung]
        jung_set = (0 if cho in (0, 15) else 1) + (2 if jong else 0)   # ㄱ·ㅋ은 따로
        # 2) 자모 데이터의 위치
        a = (cho_set * 19 + cho) * 32
        b = (JUNG_BASE + jung_set * 21 + jung) * 32
        jamo, buf = self.jamo, self.buf
        # 3) 비트 OR로 겹친다
        for i in range(32):
            buf[i] = jamo[a + i] | jamo[b + i]
        if jong:
            c = (JONG_BASE + JONG_SET[jung] * 27 + jong - 1) * 32
            for i in range(32):
                buf[i] |= jamo[c + i]

    def text(self, fb, s, x, y, color=1):
        """한글은 조합해서 16×16으로, 나머지 글자는 framebuf의 8×8 글꼴로 그린다."""
        key = 1 if color == 0 else 0
        self.palette.pixel(0, 0, key)
        self.palette.pixel(1, 0, color)
        for ch in s:
            code = ord(ch)
            if 0xAC00 <= code <= 0xD7A3:
                self.compose(code)
                fb.blit(self.glyph, x, y, key, self.palette)
                x += 16
            else:
                fb.text(ch, x, y + 5, color)      # 8×8 글자를 한글 기준선에 맞춘다
                x += 8
        return x
