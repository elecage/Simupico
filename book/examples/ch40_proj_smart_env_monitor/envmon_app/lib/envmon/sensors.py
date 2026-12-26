# envmon/sensors.py — AHT20과 조도 센서. 센서가 실패해도 장치는 멈추지 않는다
from machine import Pin, ADC
import time
import i2cutil                                  # 12장
from thsensor import AHT20                      # 16장


class Sensors:
    def __init__(self, i2c_factory, scl, sda, light_pin, log):
        self.i2c_factory = i2c_factory          # I2C를 새로 만드는 함수 (버스 복구 뒤 다시 만든다)
        self.scl, self.sda = scl, sda
        self.light = ADC(light_pin)
        self.log = log
        self.aht = None
        self.errors = 0                         # 연속 실패 횟수
        self.total_errors = 0

    def _open(self):
        self.i2c = self.i2c_factory()
        self.aht = AHT20(self.i2c)

    def read(self):
        """(온도, 습도) 또는 실패하면 None. 연속 3번 실패하면 버스를 점검·복구한다."""
        try:
            if self.aht is None:
                self._open()
            t, rh = self.aht.measure()
            if self.errors:
                self.log.info("AHT20 복구 ({}번 실패 뒤)".format(self.errors))
            self.errors = 0
            return t, rh
        except OSError as e:
            self.errors += 1
            self.total_errors += 1
            if self.errors == 1:
                self.log.warning("AHT20 읽기 실패: {!r}".format(e))
            if self.errors % 3 == 0:            # 버스가 걸렸을 수 있다 (12장)
                scl, sda = i2cutil.check_lines(self.scl, self.sda)
                if sda == i2cutil.STUCK_LOW:
                    i2cutil.recover(self.scl, self.sda)
                self.log.warning("I2C 선 SCL {}, SDA {} → 다시 연결".format(scl, sda))
                self.aht = None                 # 다음에 I2C와 센서를 다시 만든다
            return None

    def light_raw(self):
        s = 0
        for _ in range(8):
            s += self.light.read_u16()
        return s // 8
