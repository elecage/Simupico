# ch22_sensor_node.py — 10초마다 깨어나 온도를 재고, 8개가 모이면 한꺼번에 처리하는 센서 노드
# main.py로 저장한다. GP17 버튼을 누른 채 전원을 켜면 잠들지 않는다(개발 모드)
import bootstate                    # 맨 앞에서 import해야 부팅 이유를 정확히 판단한다
from machine import Pin, ADC, mem_backup
import time

LED_PIN, BUTTON_PIN = 15, 17
SLEEP_MS = 10_000
BATCH = 8                           # 백업 레지스터 칸 수만큼 모은다

count = mem_backup(1)               # 워치독 스크래치 5~7번: [0]을 개수로 쓴다
data = mem_backup(2)                # RP2350 전원 관리 블록의 스크래치 8칸: 측정값
btn = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
led = Pin(LED_PIN, Pin.OUT)


def read_temp_x100():
    """칩 온도(10장)를 0.01°C 단위 정수로. 백업 레지스터에는 32비트 정수만 넣는다."""
    adc = ADC(ADC.CORE_TEMP)
    v = sum(adc.read_u16() for _ in range(8)) / 8 * 3.3 / 65535
    return int((27 - (v - 0.706) / 0.001721) * 100)


def to_signed(v):
    return v - (1 << 32) if v & 0x8000_0000 else v


def flush(n):
    """모인 값을 처리한다. 6부에서는 여기서 Wi-Fi를 켜고 한 번에 보낸다."""
    print("보냄:", [to_signed(data[i]) / 100 for i in range(n)])
    for _ in range(2):
        led.on()
        time.sleep_ms(30)
        led.off()
        time.sleep_ms(100)


if bootstate.reason != "deepsleep":
    count[0] = 0                    # 전원을 켰거나 다른 이유로 시작: 모은 값을 버린다

n = count[0]
data[n] = read_temp_x100() & 0xFFFF_FFFF    # 음수도 32비트 부호 없는 정수로 담는다
n += 1
print("부팅 {}회째 ({}), 측정 {}/{}".format(bootstate.boots(), bootstate.reason, n, BATCH))
if n >= BATCH:
    flush(n)
    n = 0
count[0] = n

if btn.value() == 0:
    print("개발 모드: 잠들지 않습니다")   # 버튼을 누른 채 켜면 Thonny로 다시 연결할 수 있다
else:
    led.on()
    time.sleep_ms(5)                # 깨어났다는 아주 짧은 표시
    led.off()
    bootstate.deepsleep(SLEEP_MS)
