# menu.py — 보드의 /lib 폴더에 저장
"""한글 메뉴 화면 (14.10절). HangulFont(14.7절)로 그린다."""

LINE = 16           # 한 줄의 높이 (글꼴 13줄 + 여백)


class Menu:
    def __init__(self, title, items, font, rows=3):
        self.title = title
        self.items = items          # 항목 이름 목록
        self.font = font
        self.rows = rows            # 한 화면에 보이는 항목 수
        self.sel = 0                # 선택된 항목 번호
        self.top = 0                # 화면 맨 위에 보이는 항목 번호

    def move(self, step):
        """선택을 step만큼 옮긴다. 끝에서는 반대쪽 끝으로 돌아간다."""
        self.sel = (self.sel + step) % len(self.items)
        if self.sel < self.top:                       # 선택이 화면 위로 벗어남
            self.top = self.sel
        elif self.sel >= self.top + self.rows:        # 화면 아래로 벗어남
            self.top = self.sel - self.rows + 1

    def draw(self, fb):
        fb.fill(0)
        self.font.text(fb, self.title, 0, 0)
        fb.hline(0, LINE - 2, fb.width, 1)
        for row in range(self.rows):
            i = self.top + row
            if i >= len(self.items):
                break
            y = LINE + row * LINE
            if i == self.sel:                        # 선택된 항목은 반전
                fb.rect(0, y, fb.width - 6, LINE, 1, True)
                self.font.text(fb, self.items[i], 4, y + 1, 0)
            else:
                self.font.text(fb, self.items[i], 4, y + 1, 1)
        # 오른쪽 끝의 스크롤 막대: 전체 중 어디를 보고 있는지
        n = len(self.items)
        if n > self.rows:
            h = (64 - LINE) * self.rows // n
            y = LINE + (64 - LINE - h) * self.top // (n - self.rows)
            fb.rect(fb.width - 3, y, 3, h, 1, True)
