# ch08_measure.py — 코드 실행 시간을 µs 단위로 잰다
import time

N = 1000


def measure(name, func):
    start = time.ticks_us()
    func()
    elapsed = time.ticks_diff(time.ticks_us(), start)
    print(f"{name:14s} {elapsed:7d} µs  (1회 {elapsed / N:.2f} µs)")


def int_add():
    x = 0
    for i in range(N):
        x += i


def float_mul():
    x = 1.0
    for i in range(N):
        x *= 1.0001


def list_append():
    a = []
    for i in range(N):
        a.append(i)


def str_format():
    for i in range(N):
        s = f"{i}"


measure("정수 덧셈", int_add)
measure("실수 곱셈", float_mul)
measure("리스트 추가", list_append)
measure("문자열 만들기", str_format)
