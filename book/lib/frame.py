# frame.py — 보드의 /lib 폴더에 저장
"""이진 프레임 통신 (11.4절)

프레임 구조:  [0xAA] [LEN] [CMD] [DATA ...] [CHK]
  LEN  : CMD와 DATA의 바이트 수 (1~MAX_LEN)
  CHK  : LEN부터 DATA 끝까지의 XOR 체크섬
"""
import time

START = 0xAA
MAX_LEN = 32               # CMD + DATA의 최대 길이
FRAME_TIMEOUT_MS = 50      # 프레임 하나를 다 받는 데 허용하는 시간


def checksum(data):
    c = 0
    for b in data:
        c ^= b
    return c


def build(cmd, data=b""):
    """명령 번호와 데이터로 보낼 프레임(bytes)을 만든다."""
    n = 1 + len(data)
    if n > MAX_LEN:
        raise ValueError("data too long")
    body = bytes([n, cmd]) + data
    return bytes([START]) + body + bytes([checksum(body)])


class Parser:
    """받은 바이트를 하나씩 넣으면 프레임을 찾아 주는 상태 기계."""
    WAIT_START, LENGTH, BODY, CHECK = 0, 1, 2, 3

    def __init__(self):
        self.state = self.WAIT_START
        self.body = bytearray()
        self.need = 0
        self.started = 0
        self.ok = 0            # 정상 프레임 수
        self.errors = 0        # 길이·체크섬 오류 수
        self.timeouts = 0      # 프레임이 중간에 끊긴 횟수

    def feed(self, b):
        """1바이트를 넣는다. 프레임이 완성되면 (cmd, data)를, 아니면 None을 돌려준다."""
        if self.state != self.WAIT_START and \
                time.ticks_diff(time.ticks_ms(), self.started) > FRAME_TIMEOUT_MS:
            self.timeouts += 1             # 너무 오래 걸린 프레임은 버리고 처음부터
            self.state = self.WAIT_START

        if self.state == self.WAIT_START:
            if b == START:
                self.started = time.ticks_ms()
                self.state = self.LENGTH
        elif self.state == self.LENGTH:
            if 1 <= b <= MAX_LEN:
                self.need = b
                self.body = bytearray([b])
                self.state = self.BODY
            else:                          # 있을 수 없는 길이: 잘못 찾은 시작 바이트
                self.errors += 1
                self.state = self.WAIT_START
        elif self.state == self.BODY:
            self.body.append(b)
            if len(self.body) == self.need + 1:
                self.state = self.CHECK
        elif self.state == self.CHECK:
            self.state = self.WAIT_START
            if checksum(self.body) == b:
                self.ok += 1
                return self.body[1], bytes(self.body[2:])
            self.errors += 1
        return None
