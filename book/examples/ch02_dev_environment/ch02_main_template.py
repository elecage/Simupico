# ch02_main_template.py — 보드에 main.py로 저장해서 사용
# 2.5 시작 지연 + BOOTSEL 버튼 안전 모드를 갖춘 main.py 틀
import time
import sys
import rp2
from machine import Pin

led = Pin("LED", Pin.OUT)

# 1) 시작 지연: 2초 동안 LED를 켜 두고 기다린다
led.on()
time.sleep(2)
led.off()

# 2) 안전 모드: 이때 BOOTSEL 버튼이 눌려 있으면 프로그램을 실행하지 않는다
if rp2.bootsel_button():
    print("안전 모드: main.py를 실행하지 않고 REPL로 갑니다.")
    sys.exit()

# 3) 본 프로그램
print("프로그램 시작")
while True:
    led.toggle()
    time.sleep(0.5)
