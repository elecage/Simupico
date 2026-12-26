# padctrl.py — 보드의 /lib 폴더에 저장
"""RP2350 GPIO 패드의 구동 강도와 슬루율을 설정한다 (데이터시트 9.11.3절)."""
import machine

_PADS_BANK0 = 0x40038000       # PADS_BANK0_BASE
_SET = 0x2000                  # 원자적 비트 설정 주소 (데이터시트 2.1.3절)
_CLR = 0x3000                  # 원자적 비트 지우기 주소

DRIVE_2MA, DRIVE_4MA, DRIVE_8MA, DRIVE_12MA = 0, 1, 2, 3
_DRIVE_MA = (2, 4, 8, 12)


def _addr(gpio):
    return _PADS_BANK0 + 0x04 + 4 * gpio


def set_drive(gpio, strength):
    """구동 강도를 DRIVE_2MA ~ DRIVE_12MA 중 하나로 정한다."""
    a = _addr(gpio)
    machine.mem32[a + _CLR] = 0x30              # 5:4 비트 지우기
    machine.mem32[a + _SET] = (strength & 3) << 4


def set_slew_fast(gpio, fast):
    """True면 빠른 슬루율, False면 느린 슬루율."""
    machine.mem32[_addr(gpio) + (_SET if fast else _CLR)] = 0x01


def pad_info(gpio):
    """현재 패드 설정을 문자열로 돌려준다."""
    v = machine.mem32[_addr(gpio)]
    return "GP%d: 구동 %dmA, 슬루율 %s" % (
        gpio, _DRIVE_MA[(v >> 4) & 3], "빠름" if v & 1 else "느림")
