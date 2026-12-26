# ch12_alarm_once.py — 매분 알람: 플래그를 지우지 않으면 생기는 문제 (기본 예제)
from machine import I2C, Pin
from ds3231 import DS3231

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
ds = DS3231(i2c)
sqw = Pin(22, Pin.IN, Pin.PULL_UP)

ALARM_SEC = (ds.datetime()[6] + 5) % 60    # 지금부터 5초 뒤의 "초"
ds.set_alarm1(second=ALARM_SEC)            # 매분 ALARM_SEC초에 울림


def on_alarm(pin):
    print("알람!")


sqw.irq(trigger=Pin.IRQ_FALLING, handler=on_alarm)
print(f"매분 {ALARM_SEC}초에 알람이 울립니다.")
