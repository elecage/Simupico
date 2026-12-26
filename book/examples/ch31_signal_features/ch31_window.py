# ch31_window.py — 겹치지 않는 창과 겹치는 창이 같은 동작을 어떻게 담는지 비교한다
import math

FS, SIZE = 100, 200                         # 100Hz, 창 하나 = 2초
signal = [0.0] * 800                        # 8초짜리 가짜 신호
for k in range(150, 270):                   # 1.5~2.7초에 1.2초짜리 흔들기
    signal[k] = math.sin(2 * math.pi * 2.5 * k / FS)


def energy(xs):
    return sum(v * v for v in xs) / len(xs)


for hop in (200, 50):                       # 200: 겹침 없음, 50: 75% 겹침
    print("== 홉 {}개 ({}% 겹침)".format(hop, 100 - 100 * hop // SIZE))
    for start in range(0, len(signal) - SIZE + 1, hop):
        e = energy(signal[start:start + SIZE])
        if e > 0.01:
            print("  창 {:.1f}~{:.1f}초: 에너지 {:.3f} {}".format(
                start / FS, (start + SIZE) / FS, e, "#" * int(e * 60)))
