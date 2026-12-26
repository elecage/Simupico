# ds3231.py — 보드의 /lib 폴더에 저장
"""DS3231 RTC 드라이버 (12.6절).

시각은 machine.RTC.datetime()과 같은 순서의 튜플로 주고받는다.
    (연, 월, 일, 요일, 시, 분, 초, 서브초)
요일은 0=월요일 ~ 6=일요일이다. DS3231 안에는 1~7로 저장한다.
연도는 2000~2099년만 다룬다.
"""
from micropython import const

_REG_TIME = const(0x00)       # 초~연 (7바이트)
_REG_ALARM1 = const(0x07)     # 알람 1: 초, 분, 시, 일/요일 (4바이트)
_REG_CONTROL = const(0x0E)
_REG_STATUS = const(0x0F)
_REG_TEMP = const(0x11)       # 온도 상위, 하위 (2바이트)

# 제어 레지스터(0x0E)의 비트
_CONV = const(0x20)           # 온도 변환 시작
_RS_MASK = const(0x18)        # 사각파 주파수 선택 (RS2, RS1)
_INTCN = const(0x04)          # 1: 인터럽트 출력, 0: 사각파 출력
_A1IE = const(0x01)           # 알람 1 인터럽트 허용

# 상태 레지스터(0x0F)의 비트
_OSF = const(0x80)            # 발진 정지 플래그 (시각을 믿을 수 없음)
_BSY = const(0x04)            # 온도 변환 중
_A1F = const(0x01)            # 알람 1 발생

_MASK = const(0x80)           # 알람 레지스터의 "이 항목은 비교하지 않음" 비트

SQW_FREQS = (1, 1024, 4096, 8192)    # 사각파로 낼 수 있는 주파수 (Hz)


def bcd2dec(b):
    """BCD 1바이트 → 10진수. 예: 0x45 → 45"""
    return (b >> 4) * 10 + (b & 0x0F)


def dec2bcd(d):
    """10진수(0~99) → BCD 1바이트. 예: 45 → 0x45"""
    return ((d // 10) << 4) | (d % 10)


class DS3231:
    ADDR = 0x68

    def __init__(self, i2c, addr=ADDR):
        self.i2c = i2c
        self.addr = addr
        self._b1 = bytearray(1)          # 버퍼는 한 번만 만들어 두고 다시 쓴다
        self._b2 = bytearray(2)
        self._b4 = bytearray(4)
        self._b7 = bytearray(7)
        self._read_byte(_REG_STATUS)     # 응답이 없으면 여기서 OSError

    # ---- 레지스터 읽기·쓰기 ----
    def _read_byte(self, reg):
        self.i2c.readfrom_mem_into(self.addr, reg, self._b1)
        return self._b1[0]

    def _write_byte(self, reg, value):
        self._b1[0] = value
        self.i2c.writeto_mem(self.addr, reg, self._b1)

    def _update(self, reg, mask, value):
        """reg에서 mask에 해당하는 비트만 value로 바꾼다 (나머지 비트는 그대로)."""
        old = self._read_byte(reg)
        self._write_byte(reg, (old & ~mask) | (value & mask))

    # ---- 시각 ----
    def datetime(self, dt=None):
        """인자가 없으면 시각을 읽고, 튜플을 주면 그 시각으로 설정한다."""
        b = self._b7
        if dt is None:
            self.i2c.readfrom_mem_into(self.addr, _REG_TIME, b)   # 7바이트를 한 번에
            second = bcd2dec(b[0] & 0x7F)
            minute = bcd2dec(b[1] & 0x7F)
            if b[2] & 0x40:                          # 12시간제로 설정되어 있으면
                hour = bcd2dec(b[2] & 0x1F) % 12
                if b[2] & 0x20:                      # PM
                    hour += 12
            else:                                    # 24시간제
                hour = bcd2dec(b[2] & 0x3F)
            weekday = (b[3] & 0x07) - 1              # 1~7 → 0~6
            day = bcd2dec(b[4] & 0x3F)
            month = bcd2dec(b[5] & 0x1F)
            year = 2000 + bcd2dec(b[6])
            return (year, month, day, weekday, hour, minute, second, 0)

        year, month, day, weekday, hour, minute, second = dt[:7]
        if not (2000 <= year <= 2099 and 1 <= month <= 12 and 1 <= day <= 31
                and 0 <= weekday <= 6 and 0 <= hour <= 23
                and 0 <= minute <= 59 and 0 <= second <= 59):
            raise ValueError("잘못된 시각: " + str(dt))
        b[0] = dec2bcd(second)
        b[1] = dec2bcd(minute)
        b[2] = dec2bcd(hour)                         # 24시간제 (비트 6 = 0)
        b[3] = weekday + 1
        b[4] = dec2bcd(day)
        b[5] = dec2bcd(month)
        b[6] = dec2bcd(year - 2000)
        self.i2c.writeto_mem(self.addr, _REG_TIME, b)     # 7바이트를 한 번에
        self._update(_REG_STATUS, _OSF, 0)                # 시각이 유효함을 표시

    def lost_power(self):
        """발진이 멈춘 적이 있으면 True. 이때 읽은 시각은 믿을 수 없다."""
        return bool(self._read_byte(_REG_STATUS) & _OSF)

    # ---- 온도 ----
    def temperature(self):
        """칩 온도 (°C, 0.25 단위). 칩이 64초마다 스스로 갱신한 값을 읽는다."""
        b = self._b2
        self.i2c.readfrom_mem_into(self.addr, _REG_TEMP, b)
        msb = b[0] - 256 if b[0] & 0x80 else b[0]     # 2의 보수 (영하)
        return msb + (b[1] >> 6) * 0.25

    def convert_temperature(self):
        """온도 변환을 지금 시작한다. 끝날 때까지 약 0.2초가 걸린다."""
        if not (self._read_byte(_REG_STATUS) & _BSY):
            self._update(_REG_CONTROL, _CONV, _CONV)

    def converting(self):
        """온도 변환 중이면 True."""
        return bool(self._read_byte(_REG_CONTROL) & _CONV)

    # ---- 알람 1 ----
    def set_alarm1(self, second=None, minute=None, hour=None):
        """알람 1을 설정하고 인터럽트 출력을 켠다.

        second만 주면 매분, minute까지 주면 매시, hour까지 주면 매일 울린다.
        모두 None이면 매초 울린다.
        """
        if (minute is not None and second is None) or \
           (hour is not None and minute is None):
            raise ValueError("초 → 분 → 시 순서로만 지정할 수 있음")
        if not ((second is None or 0 <= second <= 59) and
                (minute is None or 0 <= minute <= 59) and
                (hour is None or 0 <= hour <= 23)):
            raise ValueError("알람 시각의 범위가 잘못됨")
        b = self._b4
        b[0] = _MASK if second is None else dec2bcd(second)
        b[1] = _MASK if minute is None else dec2bcd(minute)
        b[2] = _MASK if hour is None else dec2bcd(hour)
        b[3] = _MASK                                  # 날짜·요일은 비교하지 않음
        self.i2c.writeto_mem(self.addr, _REG_ALARM1, b)
        self.clear_alarm1()
        self._update(_REG_CONTROL, _INTCN | _A1IE, _INTCN | _A1IE)

    def alarm1_fired(self):
        """알람 1이 울렸으면 True (clear_alarm1()을 부를 때까지 유지)."""
        return bool(self._read_byte(_REG_STATUS) & _A1F)

    def clear_alarm1(self):
        """알람 1 플래그를 지운다. 이때 SQW 핀이 다시 HIGH로 돌아간다."""
        self._update(_REG_STATUS, _A1F, 0)

    def disable_alarm1(self):
        self._update(_REG_CONTROL, _A1IE, 0)
        self.clear_alarm1()

    # ---- 사각파 출력 ----
    def square_wave(self, freq=None):
        """SQW 핀으로 사각파를 낸다. freq: 1, 1024, 4096, 8192. None이면 끈다.

        사각파를 내는 동안에는 SQW 핀을 알람 인터럽트로 쓸 수 없다.
        """
        if freq is None:
            self._update(_REG_CONTROL, _INTCN, _INTCN)
            return
        if freq not in SQW_FREQS:
            raise ValueError("주파수는 1, 1024, 4096, 8192 중 하나")
        rs = SQW_FREQS.index(freq) << 3
        self._update(_REG_CONTROL, _RS_MASK | _INTCN, rs)
