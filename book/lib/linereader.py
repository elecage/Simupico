# linereader.py — 보드의 /lib 폴더에 저장
"""UART에서 한 줄씩 받는 비차단 줄 수신기 (11.3절).

readline()과 달리, 줄 끝('\\n')이 도착할 때까지 받은 글자를 모아 두었다가
완성된 줄만 돌려준다. 기다리는 동안 프로그램이 멈추지 않는다.
"""


class LineReader:
    def __init__(self, uart, max_len=128):
        self.uart = uart
        self.max_len = max_len         # 한 줄의 최대 길이 (넘으면 그 줄을 버림)
        self.buf = bytearray()
        self.one = bytearray(1)        # 1바이트 읽기용 (매번 새 객체를 만들지 않음)
        self.skipping = False          # 너무 긴 줄을 버리는 중인가
        self.too_long = 0              # 길이 초과로 버린 줄의 수

    def poll(self):
        """완성된 줄 하나를 bytes로 돌려준다('\\r\\n' 제외). 아직 없으면 None."""
        while self.uart.any():
            self.uart.readinto(self.one)
            b = self.one[0]
            if b == 0x0A:                          # '\n': 줄 끝
                if self.skipping:
                    self.skipping = False
                    continue
                line = bytes(self.buf)
                self.buf = bytearray()
                if line.endswith(b"\r"):
                    line = line[:-1]
                if line:
                    return line
            elif self.skipping:
                continue
            elif len(self.buf) < self.max_len:
                self.buf.append(b)
            else:                                  # 줄이 너무 길다: 다음 줄 끝까지 버림
                self.buf = bytearray()
                self.skipping = True
                self.too_long += 1
        return None
