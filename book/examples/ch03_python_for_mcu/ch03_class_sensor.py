# ch03_class_sensor.py
from machine import ADC


class ChipTempSensor:
    """칩 내장 온도 센서. 최근 측정값의 평균도 계산한다."""

    def __init__(self, history=10):
        self.adc = ADC(ADC.CORE_TEMP)
        self.history = history
        self.values = []

    def read(self):
        """온도를 읽고 기록에 추가한 뒤 돌려준다."""
        voltage = self.adc.read_u16() * 3.3 / 65535
        temp = 27 - (voltage - 0.706) / 0.001721
        self.values.append(temp)
        if len(self.values) > self.history:
            self.values.pop(0)          # 가장 오래된 값을 버림
        return temp

    def average(self):
        """최근 측정값의 평균을 돌려준다. 기록이 없으면 None."""
        if not self.values:
            return None
        return sum(self.values) / len(self.values)


sensor = ChipTempSensor(history=5)
for _ in range(8):
    t = sensor.read()
    print(f"현재 {t:.2f} °C, 최근 평균 {sensor.average():.2f} °C")
