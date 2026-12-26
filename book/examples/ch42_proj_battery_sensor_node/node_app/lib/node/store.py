# node/store.py — deepsleep을 지나도 남는 백업 레지스터에 측정값과 상태를 둔다 (22.3절)
"""mem_backup(0)은 bootstate가 쓴다. 이 모듈은 나머지 두 영역을 쓴다.
  mem_backup(1) [0] 모인 측정값 수   [1] 연속 보내기 실패 수   [2] 상태 (아래 비트)
  mem_backup(2) [0..7] 측정값 (logic.pack으로 포장한 32비트 정수)
전원을 끄면 모두 지워진다.
"""
from machine import mem_backup

SLOTS = 8
_meta = mem_backup(1)
_data = mem_backup(2)
B_STATE = 0x3                                   # 배터리 상태 (logic.NORMAL, LOW, CRITICAL)
B_SKIP = 0xF0                                   # 남은 건너뛸 보내기 기회 수 (4비트)


def clear():
    _meta[0] = _meta[1] = _meta[2] = 0


def count():
    return _meta[0]


def add(v):
    """측정값 하나를 넣는다. 가득 차면 가장 오래된 값을 버린다."""
    n = _meta[0]
    if n == SLOTS:
        for i in range(SLOTS - 1):
            _data[i] = _data[i + 1]
        n -= 1
    _data[n] = v
    _meta[0] = n + 1


def items():
    return [_data[i] for i in range(_meta[0])]


def take_all():
    """보낸 뒤: 모인 값을 비운다."""
    _meta[0] = 0


def fails():
    return _meta[1]


def set_fails(n):
    _meta[1] = n


def state():
    return _meta[2] & B_STATE


def set_state(s):
    _meta[2] = (_meta[2] & ~B_STATE) | s


def skip():
    return (_meta[2] & B_SKIP) >> 4


def set_skip(n):
    _meta[2] = (_meta[2] & ~B_SKIP) | (min(n, 15) << 4)
