# ch23_fragment.py — 여유 메모리가 충분해도 큰 덩어리를 잡지 못하는 단편화
import gc
import micropython

gc.collect()
free0 = gc.mem_free()
print("여유 메모리: {}KB".format(free0 // 1024))

# 작은 조각을 빽빽하게 잡은 뒤 하나 건너 하나씩 놓아준다 → 구멍이 숭숭 뚫린 메모리
keep = [bytearray(1000) for _ in range(free0 // 1100)]
for i in range(0, len(keep), 2):
    keep[i] = None
gc.collect()
print("조각을 반쯤 놓아준 뒤 여유: {}KB".format(gc.mem_free() // 1024))
micropython.mem_info()                       # 가장 큰 빈 덩어리(max free)를 보여 준다

try:
    big = bytearray(50_000)                  # 여유는 충분하지만 이어진 50KB가 없다
    print("50KB 할당 성공")
except MemoryError:
    print("MemoryError: 여유 메모리는 있지만 이어진 50KB가 없음")
keep = None
gc.collect()
big = bytearray(50_000)
print("조각을 모두 놓아준 뒤 50KB 할당 성공")
