# ch08_timer_blink.py — Timer로 보드 LED를 1초마다 바꾼다
from machine import Pin, Timer

led = Pin("LED", Pin.OUT, value=0)


def blink(t):                   # t: 콜백을 부른 Timer 객체
    led.toggle()


tim = Timer(mode=Timer.PERIODIC, period=1000, callback=blink)
