# logger.py — 보드의 /lib 폴더에 저장
"""RAM에 모았다가 한꺼번에 파일로 쓰는 로그 (23.3절).

- 기록은 먼저 RAM의 리스트에 쌓고, 줄 수가 차거나 경고 이상이 오면 파일에 쓴다.
- 파일이 max_bytes를 넘으면 log.txt → log1.txt로 이름을 바꾸고 새로 시작한다 (최대 2개).
- exception()은 예외의 전체 추적 정보(traceback)를 남긴다.
"""
import io
import os
import sys
import time

DEBUG, INFO, WARNING, ERROR = 10, 20, 30, 40
_NAMES = {DEBUG: "D", INFO: "I", WARNING: "W", ERROR: "E"}


def _exists(path):
    try:
        os.stat(path)
        return True
    except OSError:
        return False


class Logger:
    def __init__(self, path="/log.txt", level=INFO, max_bytes=16_384, buffer_lines=20,
                 echo=True):
        self.path = path
        self.old = path.replace(".txt", "1.txt")
        self.level = level
        self.max_bytes = max_bytes
        self.buffer_lines = buffer_lines
        self.echo = echo                    # print()로도 보여 줄지
        self.buf = []
        self.write_errors = 0

    def _stamp(self):
        t = time.localtime()
        if t[0] >= 2024:                    # 시계를 맞췄으면 날짜·시각 (12장 RTC, 24장 NTP)
            return "{:04d}-{:02d}-{:02d} {:02d}:{:02d}:{:02d}".format(*t[:6])
        return "+{}ms".format(time.ticks_ms())  # 아니면 부팅 뒤 경과 시간

    def log(self, level, msg):
        if level < self.level:
            return
        line = "{} {} {}".format(self._stamp(), _NAMES.get(level, "?"), msg)
        if self.echo:
            print(line)
        self.buf.append(line)
        if level >= WARNING or len(self.buf) >= self.buffer_lines:
            self.flush()                    # 중요한 기록은 바로 남긴다

    def debug(self, msg):
        self.log(DEBUG, msg)

    def info(self, msg):
        self.log(INFO, msg)

    def warning(self, msg):
        self.log(WARNING, msg)

    def error(self, msg):
        self.log(ERROR, msg)

    def exception(self, e, msg="예외"):
        s = io.StringIO()
        sys.print_exception(e, s)           # 파일 이름과 줄 번호가 든 추적 정보
        self.log(ERROR, msg + "\n" + s.getvalue().rstrip())

    def flush(self):
        if not self.buf:
            return
        try:
            self._rotate()
            with open(self.path, "a") as f:
                for line in self.buf:
                    f.write(line)
                    f.write("\n")
            self.buf.clear()
        except OSError:
            self.write_errors += 1          # 플래시가 꽉 찼거나 파일 시스템 오류
            if len(self.buf) > 4 * self.buffer_lines:
                del self.buf[:self.buffer_lines]    # 쓰지 못한 기록이 메모리를 다 먹지 않게

    def _rotate(self):
        try:
            size = os.stat(self.path)[6]
        except OSError:
            return                          # 파일이 아직 없음
        if size < self.max_bytes:
            return
        if _exists(self.old):
            os.remove(self.old)
        os.rename(self.path, self.old)

    def tail(self, n=10):
        """최근 n줄 (파일 + 아직 쓰지 않은 RAM 기록)."""
        lines = []
        for p in (self.old, self.path):
            if _exists(p):
                with open(p) as f:
                    for line in f:
                        lines.append(line.rstrip("\n"))
                        if len(lines) > n:
                            lines.pop(0)
        lines.extend(self.buf)
        return lines[-n:]
