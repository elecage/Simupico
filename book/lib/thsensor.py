# thsensor.py — 보드의 /lib 폴더에 저장
"""I2C 온습도 센서 AHT20, SHT31 드라이버와 이슬점·불쾌지수 계산 (16.4절).

두 클래스 모두 measure()를 부르면 (기온 °C, 상대습도 %)를 돌려준다.
데이터가 깨졌으면 CRC 검사에서 OSError를 낸다.
"""
import math
import time


def crc8(data, init=0xFF):
    """다항식 x^8 + x^5 + x^4 + 1(0x31), 초깃값 0xFF인 CRC-8. AHT20과 SHT31이 같은 방식을 쓴다."""
    crc = init
    for b in data:
        crc ^= b
        for _ in range(8):
            crc = ((crc << 1) ^ 0x31) & 0xFF if crc & 0x80 else (crc << 1) & 0xFF
    return crc


class AHT20:
    ADDR = 0x38

    def __init__(self, i2c, addr=ADDR):
        self.i2c = i2c
        self.addr = addr
        self.buf = bytearray(7)
        time.sleep_ms(100)                          # 전원을 켜고 100ms 뒤부터 명령을 받는다
        if self.status() & 0x18 != 0x18:            # 보정 상태 비트가 꺼져 있으면 초기화
            self.i2c.writeto(self.addr, b"\xBE\x08\x00")
            time.sleep_ms(10)
            if self.status() & 0x18 != 0x18:
                raise OSError("AHT20 초기화 실패")

    def status(self):
        self.i2c.writeto(self.addr, b"\x71")
        return self.i2c.readfrom(self.addr, 1)[0]

    def measure(self):
        self.i2c.writeto(self.addr, b"\xAC\x33\x00")   # 측정 시작
        time.sleep_ms(80)
        for _ in range(5):                              # 상태의 7번 비트가 1이면 아직 측정 중
            self.i2c.readfrom_into(self.addr, self.buf)
            if not self.buf[0] & 0x80:
                break
            time.sleep_ms(10)
        else:
            raise OSError("AHT20 측정 시간 초과")
        b = self.buf
        if crc8(b[:6]) != b[6]:
            raise OSError("AHT20 CRC 오류")
        raw_rh = (b[1] << 12) | (b[2] << 4) | (b[3] >> 4)    # 20비트 습도
        raw_t = ((b[3] & 0x0F) << 16) | (b[4] << 8) | b[5]   # 20비트 온도
        rh = raw_rh * 100 / 1048576
        t = raw_t * 200 / 1048576 - 50
        return t, rh


class SHT31:
    ADDR = 0x44                     # ADDR 핀을 VDD에 연결하면 0x45

    def __init__(self, i2c, addr=ADDR):
        self.i2c = i2c
        self.addr = addr
        self.buf = bytearray(6)

    def measure(self):
        self.i2c.writeto(self.addr, b"\x24\x00")   # 1회 측정, 높은 반복 정밀도, 클럭 스트레칭 없음
        time.sleep_ms(16)                           # 최대 15ms
        self.i2c.readfrom_into(self.addr, self.buf)
        b = self.buf
        if crc8(b[0:2]) != b[2] or crc8(b[3:5]) != b[5]:
            raise OSError("SHT31 CRC 오류")
        raw_t = b[0] << 8 | b[1]
        raw_rh = b[3] << 8 | b[4]
        t = -45 + 175 * raw_t / 65535
        rh = 100 * raw_rh / 65535
        return t, rh


def dew_point(t, rh):
    """이슬점(°C). 마그누스 식 (a = 17.62, b = 243.12°C)."""
    g = math.log(rh / 100) + 17.62 * t / (243.12 + t)
    return 243.12 * g / (17.62 - g)


def discomfort_index(t, rh):
    """불쾌지수 (기상청 식)."""
    return 1.8 * t - 0.55 * (1 - rh / 100) * (1.8 * t - 26) + 32
