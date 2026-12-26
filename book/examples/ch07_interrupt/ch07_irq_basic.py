# ch07_irq_basic.py — 인터럽트로 버튼 눌림을 놓치지 않는다
from machine import Pin
import time

BUTTON_PIN = 17
LED_PIN = 15

button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
led = Pin(LED_PIN, Pin.OUT, value=0)

pressed = False                     # ISR과 메인이 함께 쓰는 변수


def on_press(pin):
    """버튼이 눌린 순간 불린다. 표시만 하고 바로 끝낸다."""
    global pressed
    pressed = True


button.irq(handler=on_press, trigger=Pin.IRQ_FALLING)

try:
    while True:
        if pressed:
            pressed = False
            led.toggle()
            print("눌림 처리")

        time.sleep(2)               # 오래 걸리는 작업 (7.1절과 같음)
finally:
    button.irq(handler=None)        # 인터럽트 해제
    led.off()
