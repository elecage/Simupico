# ch45_adc_dma.py — 개선 예제: ADC가 정해진 간격으로 변환하고 DMA가 옮긴다 (45.2절)
# 배선은 ch45_adc_loop.py와 같다. scope_app/lib/scope/를 보드의 /lib/scope/에 올린다
from machine import Pin, PWM
import array
import time
import gc
from scope.adcdma import AdcDma
from scope import measure

WIFI = False
N, RATE = 4000, 500_000

pwm = PWM(Pin(15), freq=1000, duty_u16=int(0.3 * 65535))
if WIFI:
    import wifi
    from settings import load_secrets
    sec = load_secrets()
    wifi.connect(sec["ssid"], sec["password"])

a = AdcDma(26)
buf = array.array("H", bytes(2 * N))
for k in range(5):
    t0 = time.ticks_us()
    rate = a.start(buf, RATE)
    junk = [bytearray(100) for _ in range(50)]  # 수집하는 동안 CPU는 다른 일을 한다
    gc.collect()
    while a.busy():
        pass
    over = a.stop()
    dt = time.ticks_diff(time.ticks_us(), t0)
    m = measure.analog(buf, 0, N, rate)
    print("{}: {}개 {}µs (예상 {:.0f}µs), 넘침 {}, 주파수 {:.2f}Hz, 듀티 {:.3f}".format(
        k, N, dt, N / rate * 1e6, over, m["freq"] or 0, m["duty"] or 0))
a.close()
