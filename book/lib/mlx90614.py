# mlx90614.py — 보드의 /lib 폴더에 저장
"""적외선 온도 센서 MLX90614 드라이버와 방사율 보정 (16.5절).

I2C(SMBus) 주소 0x5A. 버스 클럭은 100kHz 이하로 쓴다.
읽은 데이터는 PEC(CRC-8)로 검사하고, 틀리면 OSError를 낸다.
"""

TA = 0x06               # RAM: 센서 자신의 온도(주변 온도)
TOBJ1 = 0x07            # RAM: 물체 온도


def pec(data):
    """SMBus PEC. 다항식 x^8 + x^2 + x + 1(0x07), 초깃값 0인 CRC-8."""
    crc = 0
    for b in data:
        crc ^= b
        for _ in range(8):
            crc = ((crc << 1) ^ 0x07) & 0xFF if crc & 0x80 else (crc << 1) & 0xFF
    return crc


class MLX90614:
    ADDR = 0x5A

    def __init__(self, i2c, addr=ADDR):
        self.i2c = i2c
        self.addr = addr

    def read_raw(self, reg):
        """레지스터 하나(16비트)를 읽는다. PEC와 오류 플래그를 검사한다."""
        d = self.i2c.readfrom_mem(self.addr, reg, 3)      # LSB, MSB, PEC
        a = self.addr << 1
        if pec(bytes((a, reg, a | 1, d[0], d[1]))) != d[2]:
            raise OSError("MLX90614 PEC 오류")
        raw = d[1] << 8 | d[0]
        if raw & 0x8000:                                   # 15번 비트: 측정 오류
            raise OSError("MLX90614 측정 오류 플래그")
        return raw

    def read_temp(self, reg):
        """온도(°C). 원래 값 × 0.02 = 켈빈."""
        return self.read_raw(reg) * 0.02 - 273.15

    def ambient(self):
        return self.read_temp(TA)

    def object(self):
        return self.read_temp(TOBJ1)


def correct_emissivity(t_obj, t_amb, eps):
    """센서 방사율 1.0으로 잰 물체 온도를 방사율 eps인 물체의 온도로 고친다(근사).

    주변의 반사 복사가 주변 온도와 같다고 보고, 온도의 4제곱(켈빈)으로 계산한다.
    """
    to4 = (t_obj + 273.15) ** 4
    ta4 = (t_amb + 273.15) ** 4
    return (ta4 + (to4 - ta4) / eps) ** 0.25 - 273.15
