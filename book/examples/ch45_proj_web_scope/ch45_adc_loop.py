# ch45_adc_loop.py — 기본 예제: 반복문에서 read_u16()으로 최대한 빨리 읽고, 샘플 간격을 잰다 (45.2절)
# 배선 (그림 45-2): 시험 신호 PWM(GP15) → 1kΩ → GP26, GP26 ↔ 100nF ↔ GND
from machine import ADC, Pin, PWM
import array
import time
import gc

WIFI = False                    # True: Wi-Fi를 켜 둔 채로 잰다 (/secrets.json 필요)
N = 2000

adc = ADC(26)
pwm = PWM(Pin(15), freq=1000, duty_u16=int(0.3 * 65535))
if WIFI:
    import wifi
    from settings import load_secrets
    sec = load_secrets()
    wifi.connect(sec["ssid"], sec["password"])

buf = array.array("H", bytes(2 * N))
ts = array.array("I", bytes(4 * N))
gc.collect()
for i in range(N):
    buf[i] = adc.read_u16() >> 4                # 16비트로 늘린 값 → 12비트 원값
    ts[i] = time.ticks_us()

gaps = [time.ticks_diff(ts[i], ts[i - 1]) for i in range(1, N)]
avg = time.ticks_diff(ts[-1], ts[0]) / (N - 1)
long = sum(1 for g in gaps if g > 2 * avg)
print("샘플 {}개, 평균 간격 {:.1f}µs ({:.0f}S/s)".format(N, avg, 1e6 / avg))
print("간격 최소 {}µs, 최대 {}µs, 평균의 2배를 넘은 간격 {}번".format(min(gaps), max(gaps), long))
