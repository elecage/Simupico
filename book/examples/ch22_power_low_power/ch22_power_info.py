# ch22_power_info.py — 지금 어떤 전원으로 동작하는지, 배터리 전압과 부팅 이유를 확인한다
from machine import Pin, ADC, freq
import bootstate

BAT_PIN = 28                        # 10장 배터리 분압 회로 (100kΩ + 100kΩ)
RATIO = 2.0                         # 분압비
VREF = 3.3

vbus = Pin("WL_GPIO2", Pin.IN)      # 무선 칩의 GPIO2: USB(VBUS)에 전원이 있으면 1
bat = ADC(BAT_PIN)


def battery_v(n=16):
    s = 0
    for _ in range(n):
        s += bat.read_u16()
    return s / n / 65535 * VREF * RATIO


print("부팅 이유:", bootstate.reason, "/ 부팅 횟수:", bootstate.boots())
print("USB 전원:", "있음" if vbus.value() else "없음 (배터리)")
print("배터리 전압: {:.2f}V".format(battery_v()))
print("CPU 클럭: {}MHz".format(freq() // 1_000_000))
