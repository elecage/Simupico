# ch21_thread_basic.py — 코어 1에서 LED를 깜빡이고, 코어 0은 따로 일을 한다
from machine import Pin
import _thread
import time

LED_PIN = 14

run = True                          # 두 코어가 함께 보는 변수


def core1_blink():
    led = Pin(LED_PIN, Pin.OUT)
    while run:
        led.toggle()
        time.sleep_ms(100)          # 코어 1만 잠든다. 코어 0은 영향 없음
    led.off()


def main():
    global run
    _thread.start_new_thread(core1_blink, ())      # 코어 1에서 실행을 시작한다
    try:
        for i in range(5):
            print(i, "코어 0: 1초 동안 바쁘게 계산")
            t0 = time.ticks_ms()
            while time.ticks_diff(time.ticks_ms(), t0) < 1000:
                pass                # 코어 0이 바빠도 코어 1의 깜빡임은 그대로
    finally:
        run = False                 # 코어 1의 반복문을 끝낸다
        time.sleep_ms(200)
        print("끝")


main()
