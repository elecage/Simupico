# ch08_ticks_wrap.py — 오버플로 직전·직후의 ticks 계산을 확인한다
import time

before = time.ticks_add(0, -5)   # 0보다 5만큼 앞 = 최댓값 근처
after = time.ticks_add(before, 10)  # 10만큼 뒤 = 오버플로 후

print("before =", before)
print("after  =", after)
print("after - before            =", after - before)
print("ticks_diff(after, before) =", time.ticks_diff(after, before))
