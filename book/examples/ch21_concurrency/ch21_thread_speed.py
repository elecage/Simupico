# ch21_thread_speed.py — 같은 계산을 코어 하나와 코어 두 개로 나눠 시간을 비교한다
import _thread
import time

N = 20_000


def count_primes(lo, hi):
    n = 0
    for k in range(max(lo, 2), hi):
        d = 2
        while d * d <= k:
            if k % d == 0:
                break
            d += 1
        else:
            n += 1
    return n


result = [None]                     # 코어 1의 결과를 받을 자리


def core1_job(lo, hi):
    result[0] = count_primes(lo, hi)


def main():
    t0 = time.ticks_ms()
    single = count_primes(0, N)
    t_single = time.ticks_diff(time.ticks_ms(), t0)

    split = 11_500                  # 큰 수일수록 오래 걸리므로 앞쪽을 더 크게 나눈다
    t0 = time.ticks_ms()
    _thread.start_new_thread(core1_job, (split, N))
    mine = count_primes(0, split)
    while result[0] is None:        # 코어 1이 끝날 때까지 기다린다
        time.sleep_ms(1)
    t_dual = time.ticks_diff(time.ticks_ms(), t0)

    print("코어 1개: 소수 {}개, {}ms".format(single, t_single))
    print("코어 2개: 소수 {}개, {}ms ({:.2f}배 빠름)".format(mine + result[0], t_dual, t_single / t_dual))


main()
