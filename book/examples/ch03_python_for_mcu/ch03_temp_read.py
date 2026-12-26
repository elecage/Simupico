# ch03_temp_read.py
from machine import ADC

sensor = ADC(ADC.CORE_TEMP)            # 칩 내장 온도 센서

raw = sensor.read_u16()                # 0 ~ 65535 사이의 정수
voltage = raw * 3.3 / 65535        # 전압으로 변환 (실수)
temp_c = 27 - (voltage - 0.706) / 0.001721

print("원시값 :", raw, type(raw))
print("전압   :", voltage, type(voltage))
print(f"온도   : {temp_c:.1f} °C")
