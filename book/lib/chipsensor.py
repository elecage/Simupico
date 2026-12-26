# chipsensor.py — 보드의 /lib 폴더에 저장
from machine import ADC

_sensor = ADC(ADC.CORE_TEMP)


def read_temp():
    """칩 온도(°C)를 돌려준다."""
    voltage = _sensor.read_u16() * 3.3 / 65535
    return 27 - (voltage - 0.706) / 0.001721
