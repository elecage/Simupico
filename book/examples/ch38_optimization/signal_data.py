# signal_data.py — 시험용 진동 신호 (12비트 ADC 값 1,024개). 보드의 루트(/)에 저장
from array import array
import math

N = 1024


def make_samples(amplitude=600, n=N, seed=1):
    """1kHz로 잰 50Hz 사인파 + 잡음. 값은 0~4095 (12비트 ADC, read_u16() >> 4)."""
    buf = array("H", bytearray(2 * n))      # 미리 할당 (0으로 채운 2n바이트)
    x = seed
    for i in range(n):
        x = (1103515245 * x + 12345) & 0x7FFFFFFF      # 간단한 의사 난수 (어느 보드에서나 같은 값)
        noise = (x >> 16) % 61 - 30
        v = 2048 + int(amplitude * math.sin(2 * math.pi * 50 * i / 1000)) + noise
        buf[i] = min(4095, max(0, v))
    return buf
