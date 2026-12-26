# ch23_log_naive.py — 로그를 한 줄마다 파일에 열고 쓰고 닫으면 얼마나 걸리는가
import time
import os

PATH = "/naive_log.txt"
N = 100

t_max = 0
t0 = time.ticks_ms()
for i in range(N):
    t1 = time.ticks_us()
    with open(PATH, "a") as f:              # 한 줄마다 열고 닫는다
        f.write("{} 측정값 {}\n".format(time.ticks_ms(), i))
    t_max = max(t_max, time.ticks_diff(time.ticks_us(), t1))
total = time.ticks_diff(time.ticks_ms(), t0)
print("{}줄: 전체 {}ms, 한 줄 평균 {:.1f}ms, 가장 느린 줄 {:.1f}ms".format(
    N, total, total / N, t_max / 1000))
os.remove(PATH)
