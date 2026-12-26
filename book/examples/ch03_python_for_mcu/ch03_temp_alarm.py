# ch03_temp_alarm.py
from machine import ADC, Pin

sensor = ADC(ADC.CORE_TEMP)
led = Pin("LED", Pin.OUT)

voltage = sensor.read_u16() * 3.3 / 65535
temp_c = 27 - (voltage - 0.706) / 0.001721

if temp_c >= 45:
    print("경고: 칩 온도가 높습니다")
    led.on()
elif temp_c >= 35:
    print("주의: 칩 온도가 올라가고 있습니다")
    led.off()
else:
    print("정상")
    led.off()
