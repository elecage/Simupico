# scope/frame.py — 화면으로 보낼 데이터를 줄이고 바이너리로 묶는다 (45.6절)
"""휴대폰 화면의 가로 칸(cols, 400)보다 샘플이 훨씬 많다. 칸마다 무엇을 보낼지가 문제이다.

pick()     : 기본 예제. 칸마다 샘플 하나만 고른다 → 칸 사이의 짧은 펄스가 사라진다
minmax()   : 개선 예제. 칸마다 최솟값과 최댓값 → 짧은 펄스도 세로줄로 남는다
logic()    : 로직 채널. 칸마다 "0을 본 채널", "1을 본 채널" 비트 두 바이트
header()   : 16바이트 머리. 화면(index.html)이 DataView로 읽는다
"""
from array import array
import struct

KIND_ANALOG, KIND_LOGIC = 0, 1
FLAG_TRIG = 1                       # 트리거를 찾았다
FLAG_OVER = 2                       # 수집 중 FIFO가 넘쳤다
HEAD = "<BBHIII"                    # 종류, 표시, 칸 수, 번호, 샘플 속도, 화면의 샘플 수 = 16바이트


def header(kind, flags, cols, seq, rate, n):
    return struct.pack(HEAD, kind, flags, cols, seq, rate, n)


def pick(x, start, n, cols):
    out = array("H", bytes(2 * cols))
    for c in range(cols):
        out[c] = x[start + c * n // cols]
    return out


def minmax(x, start, n, cols):
    """out[2c] = 칸 c의 최솟값, out[2c+1] = 최댓값."""
    out = array("H", bytes(4 * cols))
    for c in range(cols):
        a = start + c * n // cols
        b = start + (c + 1) * n // cols
        if b <= a:
            b = a + 1
        lo = hi = x[a]
        for i in range(a + 1, b):
            v = x[i]
            if v < lo:
                lo = v
            elif v > hi:
                hi = v
        out[2 * c] = lo
        out[2 * c + 1] = hi
    return out


def logic(buf, start, n, cols):
    """out[2c] = 칸 c에서 0을 한 번이라도 본 채널의 비트, out[2c+1] = 1을 본 채널의 비트.
    둘 다 1인 채널은 그 칸 안에서 바뀌었다."""
    out = bytearray(2 * cols)
    for c in range(cols):
        a = start + c * n // cols
        b = start + (c + 1) * n // cols
        if b <= a:
            b = a + 1
        ones, zeros = 0, 0
        for i in range(a, b):
            v = buf[i]
            ones |= v
            zeros |= ~v
        out[2 * c] = zeros & 0xFF
        out[2 * c + 1] = ones
    return out
