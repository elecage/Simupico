# ch15_two_sensors.py — 두 센서를 동시에 쏠 때와 번갈아 쏠 때를 비교한다
import time
from ultrasonic import HCSR04IRQ, us_to_cm, MIN_INTERVAL_MS, BUSY

MODE = "together"           # "together": 동시에 쏜다, "alternate": 번갈아 쏜다

a = HCSR04IRQ(3, 2)         # 센서 A: TRIG GP3, ECHO GP2
b = HCSR04IRQ(7, 6)         # 센서 B: TRIG GP7, ECHO GP6


def wait_result(sensor):
    while True:
        t = sensor.result()
        if t is not None:
            return t
        time.sleep_ms(1)


def measure(sensor):
    if not sensor.start():
        return BUSY
    return wait_result(sensor)


def cm(t):
    return "  ---" if t < 0 else f"{us_to_cm(t):5.1f}"


print("모드:", MODE)
while True:
    if MODE == "together":
        ok_a = a.start()
        ok_b = b.start()                        # A와 거의 같은 순간에 쏜다
        ta = wait_result(a) if ok_a else BUSY
        tb = wait_result(b) if ok_b else BUSY
        time.sleep_ms(MIN_INTERVAL_MS)
    else:
        ta = measure(a)
        time.sleep_ms(MIN_INTERVAL_MS)          # A의 메아리가 사라진 뒤에
        tb = measure(b)                         # B를 쏜다
        time.sleep_ms(MIN_INTERVAL_MS)
    print(f"A {cm(ta)} cm    B {cm(tb)} cm")
