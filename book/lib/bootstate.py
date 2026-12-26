# bootstate.py — 보드의 /lib 폴더에 저장
"""리셋을 지나도 남는 백업 레지스터로 부팅 이유와 횟수를 기록한다 (22.3절, 23.2절).

machine.mem_backup()은 RP2350 워치독의 스크래치 레지스터(32비트 4칸)를 보여 준다.
소프트 리셋, machine.reset(), deepsleep에서 깨어날 때는 값이 남고, 전원을 끄면 지워진다.
  [0] 확인 값   [1] 리셋 직전에 하려던 일   [2] 부팅 횟수   [3] 연속 비정상 재시작 횟수
main.py의 맨 앞에서 import한다. 부팅 직후 3초 안에 import해야 소프트 리셋과 구별된다.
"""
import machine
import time

MAGIC = 0x5032_5742                 # 값이 남아 있는지 확인하는 표시
SOFT_BOOT_MS = 3000                 # 칩이 리셋되면 ticks_ms()가 0부터 다시 센다
_RUN, _SLEEP, _RESET = 1, 2, 3

_mem = machine.mem_backup()


def _detect():
    if _mem[0] != MAGIC:            # 전원을 켬: 레지스터가 0으로 지워져 있다
        _mem[0] = MAGIC
        _mem[2] = 0
        _mem[3] = 0
        return "power"
    if time.ticks_ms() > SOFT_BOOT_MS:
        return "soft"               # 소프트 리셋: 칩은 그대로라 시간이 이어진다
    intent = _mem[1]
    if intent == _SLEEP:
        return "deepsleep"
    if intent == _RESET:
        return "reset"
    if machine.reset_cause() == machine.WDT_RESET:
        return "watchdog"           # 실행 중에 워치독이 칩을 재시작했다
    return "power"


reason = _detect()                  # "power", "deepsleep", "reset", "watchdog", "soft"
if reason != "soft":
    _mem[2] += 1
if reason == "watchdog":
    _mem[3] += 1
_mem[1] = _RUN


def boots():
    """전원을 켠 뒤 칩이 시작한 횟수."""
    return _mem[2]


def crashes():
    """정상적으로 끝나지 못하고 재시작한 횟수 (clear_crashes()로 0)."""
    return _mem[3]


def clear_crashes():
    _mem[3] = 0


def deepsleep(ms):
    """깨어난 뒤 reason이 "deepsleep"이 되도록 기록하고 잠든다."""
    _mem[1] = _SLEEP
    machine.deepsleep(ms)


def reset(crash=False):
    """프로그램이 스스로 재시작한다. crash=True면 비정상 재시작으로 센다."""
    if crash:
        _mem[3] += 1
    _mem[1] = _RESET
    machine.reset()
