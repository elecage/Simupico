# ch47_gates.py — 빛 게이트 두 면으로 공의 속도와 발사각을 잰다 (47.5절)
# 배선 (그림 47-2): 앞 면 빔 8개의 비교기 출력 → GP2~GP9, 뒤 면 → GP10~GP17. 빔이 가려지면 0
import time
import gc
from speed.gates import Gates
from speed import launch

HARD = False                    # False: 소프트 IRQ (기본 예제). True: 하드 IRQ (개선 예제)
BUSY = True                     # True: 측정하는 동안 Wi-Fi처럼 바쁜 일을 흉내 낸다

g = Gates(list(range(2, 10)), list(range(10, 18)), hard=HARD)
print("가려진 빔:", g.blocked(), "(비어 있어야 한다)")
while True:
    g.arm()
    print("공을 게이트 사이로 던지세요")
    while not g.hit_a():
        time.sleep_ms(1)
    t_a = time.ticks_ms()
    while not g.done() and time.ticks_diff(time.ticks_ms(), t_a) < 1000:   # 뒤 면을 1초까지 기다린다
        if BUSY:
            junk = [bytearray(200) for _ in range(30)]   # 메모리 할당 → gc
            gc.collect()
        time.sleep_ms(1)
    time.sleep_ms(50)                           # 나머지 빔이 다 가려지기를 기다린다
    r = launch.compute(list(g.times), 8, diff=lambda a, b: time.ticks_diff(b, a), dt_max=1.0)   # 손으로 던진 느린 공도
    if r:
        print("속도 {:.2f}m/s ({:.1f}km/h), 발사각 {:+.1f}°, 두 면 사이 {:.2f}ms".format(
            r["speed"], r["speed"] * 3.6, r["angle"], r["dt_ms"]))
    else:
        print("계산할 수 없음:", list(g.times))
    time.sleep(1)
