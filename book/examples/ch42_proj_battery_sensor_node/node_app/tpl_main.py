# tpl_main.py — TPL5110이 전원을 켜 줄 때마다 한 번 재고 보내고, DONE으로 전원을 끊는다 (42.5절)
# 보드에 main.py로 저장한다 (node_app의 main.py 대신). 백업 레지스터는 전원이 끊기면 지워지므로 모으지 않는다
from machine import Pin, I2C, Timer
import time
t0 = time.ticks_ms()
done = Pin(16, Pin.OUT, value=0)                # TPL5110 DONE: LOW → HIGH가 되면 전원이 끊긴다


def power_off(t=None):
    done.on()                                   # 하드 인터럽트에서도 부를 수 있다 (할당 없음)


guard = Timer(mode=Timer.ONE_SHOT, period=25_000, callback=power_off, hard=True)  # 멈춰도 25초 뒤에는 끈다
if Pin(17, Pin.IN, Pin.PULL_UP).value() == 0:   # 개발 모드: 전원을 끊지 않는다
    guard.deinit()
    raise SystemExit("개발 모드")

import app                                      # 설정, 노드 이름, send()를 그대로 쓴다
from battery import Battery
from thsensor import AHT20
from node.logic import battery_state, pack, NORMAL, CRITICAL

PERIOD_S = 1800                                 # TPL5110의 가변저항으로 맞춘 주기 (30분)

v = Battery(app.BAT_PIN, ratio=2.0).volts()
state = battery_state(v, NORMAL, app.cfg["low_v"], app.cfg["critical_v"])
sent = False
if state != CRITICAL:                           # 위험이면 무선을 켜지 않는다
    try:
        t, rh = AHT20(I2C(0, sda=Pin(app.SDA_PIN), scl=Pin(app.SCL_PIN), freq=100_000)).measure()
        sent = app.send([pack(t, rh)], v, state, PERIOD_S, PERIOD_S)
    except OSError as e:
        print("센서 실패:", repr(e))
print("배터리 {:.2f}V | 보냄 {} | 깨어 있던 시간 {}ms".format(
    v, sent, time.ticks_diff(time.ticks_ms(), t0)))
power_off()
time.sleep_ms(200)
print("전원이 그대로입니다: USB나 다른 전원으로 켜져 있습니다")   # TPL5110이 끊었다면 이 줄은 나오지 않는다
