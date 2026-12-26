# ch13_write_cost.py — 세 가지 기록 방식에서 한 줄을 기록하는 시간을 잰다
from machine import SPI, Pin
import os
import time
import vfs
import sdcard

SCK, MOSI, MISO, CS = 10, 11, 12, 9
LINES = 50
LINE = "2026-10-16 14:20:01,27.34\n"

spi = SPI(1, sck=Pin(SCK), mosi=Pin(MOSI), miso=Pin(MISO))
vfs.mount(sdcard.SDCard(spi, Pin(CS, Pin.OUT, value=1)), "/sd")


def report(name, times):
    times.sort()
    avg = sum(times) / len(times)
    print(f"{name:12s} 평균 {avg / 1000:7.2f}ms  최대 {times[-1] / 1000:7.2f}ms")


def open_close():
    times = []
    for _ in range(LINES):
        t0 = time.ticks_us()
        with open("/sd/cost1.csv", "a") as f:
            f.write(LINE)
        times.append(time.ticks_diff(time.ticks_us(), t0))
    report("① 열고 닫기", times)


def flush_every(n, name, path):
    times = []
    with open(path, "a") as f:
        for i in range(LINES):
            t0 = time.ticks_us()
            f.write(LINE)
            if (i + 1) % n == 0:
                f.flush()
            times.append(time.ticks_diff(time.ticks_us(), t0))
    report(name, times)


open_close()
flush_every(1, "② 매번 flush", "/sd/cost2.csv")
flush_every(10, "③ 10줄마다", "/sd/cost3.csv")

for p in ("/sd/cost1.csv", "/sd/cost2.csv", "/sd/cost3.csv"):
    os.remove(p)
vfs.umount("/sd")
