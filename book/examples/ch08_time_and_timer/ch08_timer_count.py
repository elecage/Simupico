# ch08_timer_count.py — 10번 실행한 뒤 멈추고, 3초 뒤에 LED를 한 번 끈다
from machine import Pin, Timer

led = Pin("LED", Pin.OUT, value=0)
count = 0


def blink(t):
    global count
    led.toggle()
    count += 1
    print("count:", count)
    if count >= 10:
        t.deinit()                  # 10번 뒤 스스로 멈춤
        print("주기 실행 끝")
        led.on()
        Timer(mode=Timer.ONE_SHOT, period=3000, callback=off)


def off(t):
    led.off()
    print("3초 뒤 1회 실행: LED 끔")


tim = Timer(mode=Timer.PERIODIC, period=500, callback=blink)
