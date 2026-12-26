# ch03_functions.py
from machine import ADC, Pin
import time

led = Pin("LED", Pin.OUT)
sensor = ADC(ADC.CORE_TEMP)


def blink(times, on_ms=200, off_ms=300):
    """보드 LED를 times번 깜빡인다."""
    for _ in range(times):
        led.on()
        time.sleep_ms(on_ms)
        led.off()
        time.sleep_ms(off_ms)


def read_temp():
    """칩 온도(°C)를 돌려준다."""
    voltage = sensor.read_u16() * 3.3 / 65535
    return 27 - (voltage - 0.706) / 0.001721


temp = read_temp()
print(f"온도: {temp:.1f} °C")
blink(3)                      # 기본값 사용: 200ms 켜고 300ms 끔
blink(2, on_ms=1000)          # 켜는 시간만 바꿈
