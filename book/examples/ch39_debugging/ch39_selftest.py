# ch39_selftest.py — 장치를 아래층부터 차례로 점검한다: 보드 → 전원 → 핀 → I2C → 센서
import gc
import os
import sys
import time
from machine import Pin, I2C, ADC, reset_cause, PWRON_RESET, WDT_RESET
import i2cutil                                  # 12장

SDA_PIN, SCL_PIN = 20, 21
I2C_EXPECTED = {0x38: "AHT20"}                  # 이 장치에 있어야 하는 I2C 장치
INPUT_PINS = {17: "버튼"}                       # 평소에 HIGH여야 하는 입력 (내장 풀업)
MIN_FREE_RAM = 100_000                          # 바이트
MIN_FREE_FLASH = 50_000

results = []


def check(name):
    """점검 함수를 실행해 결과를 모은다. 점검 중 예외도 실패로 기록한다."""
    def deco(fn):
        try:
            ok, detail = fn()
        except Exception as e:
            ok, detail = False, "점검 중 예외 {}: {}".format(type(e).__name__, e)
        results.append((ok, name, detail))
        print("[{}] {}: {}".format("통과" if ok else "실패", name, detail))
        return fn
    return deco


@check("펌웨어")
def _():
    v = sys.implementation.version
    return v[:2] >= (1, 29), "{} {}.{}.{}".format(sys.implementation._machine, *v[:3])


@check("재시작 이유")
def _():
    c = reset_cause()
    if c == WDT_RESET:      # machine.reset(), mpremote reset도 워치독으로 재시작하므로 같은 값이 나온다
        return True, "워치독 (직접 재시작하지 않았다면 멈춘 원인을 로그에서 찾는다, 23장)"
    return True, "전원 켬" if c == PWRON_RESET else str(c)


@check("RAM 여유")
def _():
    gc.collect()
    free = gc.mem_free()
    return free >= MIN_FREE_RAM, "{}바이트".format(free)


@check("플래시 여유")
def _():
    s = os.statvfs("/")
    free = s[0] * s[3]
    return free >= MIN_FREE_FLASH, "{}바이트".format(free)


@check("칩 온도")
def _():
    v = ADC(ADC.CORE_TEMP).read_u16() * 3.3 / 65535
    t = 27 - (v - 0.706) / 0.001721
    return -10 < t < 70, "{:.1f}°C".format(t)


@check("입력 핀")
def _():
    bad = []
    for pin_no, name in INPUT_PINS.items():
        if Pin(pin_no, Pin.IN, Pin.PULL_UP).value() == 0:   # 풀업인데 LOW: 눌림 또는 GND 단락
            bad.append("GP{}({}) LOW".format(pin_no, name))
    return not bad, ", ".join(bad) or "모두 HIGH"


@check("I2C 선")
def _():
    scl, sda = i2cutil.check_lines(SCL_PIN, SDA_PIN)
    if sda == i2cutil.STUCK_LOW:
        n = i2cutil.recover(SCL_PIN, SDA_PIN)
        return n > 0, "SDA가 LOW에 붙어 있음 → 복구 {}".format("성공({}클럭)".format(n) if n > 0 else "실패")
    return (scl, sda) == (i2cutil.OK, i2cutil.OK), "SCL {}, SDA {}".format(scl, sda)


@check("I2C 장치")
def _():
    i2c = I2C(0, sda=Pin(SDA_PIN), scl=Pin(SCL_PIN), freq=100_000)    # 점검은 느린 속도로
    found = set(i2c.scan())
    missing = [name + " 0x{:02X}".format(a) for a, name in I2C_EXPECTED.items() if a not in found]
    extra = ["0x{:02X}".format(a) for a in sorted(found) if a not in I2C_EXPECTED]
    detail = "찾음 {}".format(["0x{:02X}".format(a) for a in sorted(found)])
    if missing:
        detail += ", 없음 {}".format(missing)
    if extra:
        detail += ", 모르는 장치 {}".format(extra)
    return not missing, detail


@check("AHT20 측정")
def _():
    from thsensor import AHT20                  # 16장
    i2c = I2C(0, sda=Pin(SDA_PIN), scl=Pin(SCL_PIN), freq=100_000)
    t, rh = AHT20(i2c).measure()
    return -20 < t < 60 and 0 <= rh <= 100, "{:.1f}°C {:.1f}%".format(t, rh)


failed = [name for ok, name, _ in results if not ok]
print("\n{}개 중 {}개 통과".format(len(results), len(results) - len(failed)))
if failed:
    print("먼저 볼 것:", failed[0])             # 아래층의 실패부터 고친다
