# ch37_import_cost.py — 모듈 하나를 불러올 때 드는 시간과 메모리를 잰다
import gc
import sys
import time

NAME = "ds3231"             # 12장의 RTC 모듈 (/lib에 .py 또는 .mpy로 둔다)

gc.collect()
gc.disable()                # 불러오는 동안 쓰레기 수집을 멈춰, 잠깐 쓰고 버린 메모리까지 센다
a0 = gc.mem_alloc()
t0 = time.ticks_us()
__import__(NAME)
t1 = time.ticks_us()
a1 = gc.mem_alloc()
gc.enable()
gc.collect()
a2 = gc.mem_alloc()

print("파일:", sys.modules[NAME].__file__)
print("시간: {:.1f}ms".format(time.ticks_diff(t1, t0) / 1000))
print("불러오는 동안 쓴 메모리: {}바이트".format(a1 - a0))
print("불러온 뒤 남은 메모리: {}바이트".format(a2 - a0))
