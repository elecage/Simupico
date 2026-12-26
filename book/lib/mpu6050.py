# mpu6050.py — 보드의 /lib 폴더에 저장
"""MPU6050 6축 IMU (가속도 3축 + 자이로 3축) 드라이버 (30.1절).

read()      : (ax, ay, az, gx, gy, gz)를 g와 °/s로 돌려준다. 보정값을 뺀다.
read_raw(a, k) : 원시 값(부호 있는 16비트) 6개를 배열 a의 k번째 칸부터 채운다. 메모리를 새로 쓰지 않는다.
calibrate() : 가만히 둔 상태에서 자이로 영점을 구한다. 파일에 저장하면 다음부터 자동으로 쓴다.
"""
from micropython import const
import time

ADDR = const(0x68)                  # AD0 핀을 3.3V에 연결하면 0x69
_SMPLRT_DIV = const(0x19)
_CONFIG = const(0x1A)
_GYRO_CONFIG = const(0x1B)
_ACCEL_CONFIG = const(0x1C)
_ACCEL_XOUT_H = const(0x3B)
_PWR_MGMT_1 = const(0x6B)
_WHO_AM_I = const(0x75)

ACCEL_RANGE = {2: (0, 16384), 4: (1, 8192), 8: (2, 4096), 16: (3, 2048)}      # g: (설정값, LSB/g)
GYRO_RANGE = {250: (0, 131.0), 500: (1, 65.5), 1000: (2, 32.8), 2000: (3, 16.4)}  # °/s: (설정값, LSB/°/s)
CALIB_FILE = "/imu_calib.json"


class MPU6050:
    def __init__(self, i2c, addr=ADDR, accel_g=4, gyro_dps=500, dlpf=3):
        self.i2c = i2c
        self.addr = addr
        who = i2c.readfrom_mem(addr, _WHO_AM_I, 1)[0]
        if who != 0x68:                     # 호환 칩은 다른 값을 돌려주기도 한다
            print("주의: WHO_AM_I=0x{:02X} (MPU6050은 0x68)".format(who))
        self.who = who
        self._w(_PWR_MGMT_1, 0x01)          # 잠에서 깨우고, 자이로 X축 클럭을 쓴다
        time.sleep_ms(100)
        self._w(_CONFIG, dlpf)              # 디지털 저역 통과 필터. 3이면 약 44Hz
        self._w(_SMPLRT_DIV, 9)             # 1kHz / (1 + 9) = 100Hz
        a_cfg, self.a_lsb = ACCEL_RANGE[accel_g]
        g_cfg, self.g_lsb = GYRO_RANGE[gyro_dps]
        self._w(_ACCEL_CONFIG, a_cfg << 3)
        self._w(_GYRO_CONFIG, g_cfg << 3)
        self.accel_g = accel_g
        self.gyro_dps = gyro_dps
        self._buf = bytearray(14)           # 가속도 6 + 온도 2 + 자이로 6 바이트
        self.gyro_bias = [0, 0, 0]          # 원시 값 단위
        self.load_calib()

    def _w(self, reg, val):
        self.i2c.writeto_mem(self.addr, reg, bytes((val,)))

    def read_raw(self, out, k=0):
        """out[k:k+6]에 ax, ay, az, gx, gy, gz 원시 값을 넣는다 (자이로는 영점을 뺀 값)."""
        b = self._buf
        self.i2c.readfrom_mem_into(self.addr, _ACCEL_XOUT_H, b)    # 14바이트를 한 번에 읽는다
        for i, j in ((0, 0), (1, 2), (2, 4), (3, 8), (4, 10), (5, 12)):   # 온도(6, 7)는 건너뛴다
            v = (b[j] << 8) | b[j + 1]
            if v > 32767:
                v -= 65536                  # 16비트 2의 보수 → 음수
            if i >= 3:
                v -= self.gyro_bias[i - 3]
            out[k + i] = v

    def read(self):
        r = [0] * 6
        self.read_raw(r)
        a, g = self.a_lsb, self.g_lsb
        return (r[0] / a, r[1] / a, r[2] / a, r[3] / g, r[4] / g, r[5] / g)

    def temperature(self):
        b = self.i2c.readfrom_mem(self.addr, 0x41, 2)
        v = (b[0] << 8) | b[1]
        if v > 32767:
            v -= 65536
        return v / 340 + 36.53              # 데이터시트의 변환식 (칩 내부 온도)

    def calibrate(self, n=200, save=True):
        """보드를 가만히 둔 채로 부른다. 자이로 n개의 평균을 영점으로 삼는다."""
        self.gyro_bias = [0, 0, 0]
        r = [0] * 6
        s = [0, 0, 0]
        for _ in range(n):
            self.read_raw(r)
            for k in range(3):
                s[k] += r[3 + k]
            time.sleep_ms(5)
        self.gyro_bias = [round(v / n) for v in s]
        if save:
            from safefile import save_json
            save_json(CALIB_FILE, {"gyro_bias": self.gyro_bias})
        return self.gyro_bias

    def load_calib(self):
        try:
            from safefile import load_json
        except ImportError:
            return
        self.gyro_bias = load_json(CALIB_FILE, {}).get("gyro_bias", [0, 0, 0])

    def scale(self):
        """원시 값을 물리 단위로 바꾸는 나눗셈 값 (가속도 LSB/g, 자이로 LSB/°/s)."""
        return self.a_lsb, self.g_lsb
