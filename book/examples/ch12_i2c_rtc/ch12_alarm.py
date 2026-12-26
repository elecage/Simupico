# ch12_alarm.py — 매분 알람: 인터럽트로 알아채고, 플래그를 지운 뒤 LED와 부저로 알린다
from machine import I2C, Pin, PWM
import time
from ds3231 import DS3231

ALARM_MS = 3000             # 알림 시간
BEEP_MS = 200               # 부저를 켜고 끄는 간격

i2c = I2C(0, scl=Pin(21), sda=Pin(20), freq=400_000)
ds = DS3231(i2c)
sqw = Pin(22, Pin.IN, Pin.PULL_UP)
led = Pin(15, Pin.OUT, value=0)
buzzer = PWM(Pin(18), freq=2000, duty_u16=0)

alarm_flag = False


def on_alarm(pin):
    global alarm_flag
    alarm_flag = True                      # 인터럽트 처리기에서는 표시만 한다 (7장)


ALARM_SEC = (ds.datetime()[6] + 5) % 60
ds.set_alarm1(second=ALARM_SEC)            # 플래그도 함께 지운다
sqw.irq(trigger=Pin.IRQ_FALLING, handler=on_alarm)
if sqw.value() == 0:                       # 시작할 때 이미 LOW였다면 놓친 알람
    alarm_flag = True
print(f"매분 {ALARM_SEC}초에 알람이 울립니다.")

ringing = False
ring_start = 0
try:
    while True:
        if alarm_flag:
            alarm_flag = False
            ds.clear_alarm1()              # SQW 핀이 HIGH로 돌아가 다음 하강 엣지를 받을 수 있다
            h, mi, s = ds.datetime()[4:7]
            print(f"알람! {h:02d}:{mi:02d}:{s:02d}")
            ringing = True
            ring_start = time.ticks_ms()

        if ringing:
            elapsed = time.ticks_diff(time.ticks_ms(), ring_start)
            if elapsed >= ALARM_MS:
                ringing = False
                led.off()
                buzzer.duty_u16(0)
            else:
                on = (elapsed // BEEP_MS) % 2 == 0
                led.value(on)
                buzzer.duty_u16(32768 if on else 0)
        time.sleep_ms(10)
finally:
    led.off()
    buzzer.duty_u16(0)
    ds.disable_alarm1()
