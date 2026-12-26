# ch08_localtime.py — 지금 시각을 읽고, D-day를 계산한다
import time

t = time.localtime()
print(t)
print(f"{t[0]}년 {t[1]}월 {t[2]}일 {t[3]:02d}:{t[4]:02d}:{t[5]:02d}")

now = time.time()
xmas = time.mktime((2026, 12, 25, 0, 0, 0, 0, 0))
print("크리스마스까지", (xmas - now) // 86400, "일")

later = time.localtime(now + 100 * 86400)
print(f"100일 뒤: {later[0]}년 {later[1]}월 {later[2]}일")

print("에포크:", time.localtime(0))
