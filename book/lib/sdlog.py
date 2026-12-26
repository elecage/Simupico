# sdlog.py — 보드의 /lib 폴더에 저장
"""SD 카드 마운트와 CSV 기록 (13.5절).

필요한 라이브러리: sdcard.py (micropython-lib)
"""
from machine import SPI, Pin
import os
import vfs
import sdcard


class SDStore:
    """SD 카드를 마운트하고 해제한다. 카드가 빠졌다 꽂히면 mount()를 다시 부른다."""

    def __init__(self, spi_id, sck, mosi, miso, cs, baudrate=1_320_000, path="/sd"):
        Pin(miso, Pin.IN, Pin.PULL_UP)      # 카드가 없을 때 MISO를 1로 (SPI보다 먼저)
        self.spi = SPI(spi_id, sck=Pin(sck), mosi=Pin(mosi), miso=Pin(miso))
        self.cs = Pin(cs, Pin.OUT, value=1)
        self.baudrate = baudrate
        self.path = path
        self.mounted = False

    def mount(self):
        """카드를 초기화하고 마운트한다. 성공하면 True, 실패하면 False."""
        self.unmount()
        try:
            vfs.umount(self.path)            # 이전 실행에서 남은 마운트가 있으면 해제
        except OSError:
            pass
        try:
            sd = sdcard.SDCard(self.spi, self.cs, baudrate=self.baudrate)
            vfs.mount(sd, self.path)
        except OSError as e:
            print("SD 마운트 실패:", e)
            return False
        self.mounted = True
        return True

    def unmount(self):
        if self.mounted:
            self.mounted = False
            try:
                vfs.umount(self.path)
            except OSError:
                pass

    def free_bytes(self):
        """남은 공간 (바이트)."""
        st = os.statvfs(self.path)
        return st[0] * st[3]


class CsvLogger:
    """CSV 파일에 한 줄씩 기록한다. flush_every줄마다 카드에 확정한다."""

    def __init__(self, store, name, header, flush_every=1):
        self.path = store.path + "/" + name   # name은 영문·숫자로
        self.header = header
        self.flush_every = flush_every
        self.pending = 0                      # 아직 확정하지 않은 줄 수
        try:
            new = os.stat(self.path)[6] == 0
        except OSError:                       # 파일이 없음
            new = True
        self.f = open(self.path, "a")
        if new:
            self.f.write(header + "\n")
            self.f.flush()

    def write(self, line):
        """한 줄을 기록한다. 카드 오류가 나면 OSError를 그대로 올린다."""
        self.f.write(line + "\n")
        self.pending += 1
        if self.pending >= self.flush_every:
            self.f.flush()
            self.pending = 0

    def close(self):
        """파일을 닫는다. 카드가 빠져 닫을 수 없어도 예외를 내지 않는다."""
        if self.f is not None:
            try:
                self.f.close()
            except OSError:
                pass
            self.f = None
