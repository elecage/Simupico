# ch21_race.py — 두 코어가 같은 변수를 동시에 늘리면 일부가 사라진다
import _thread
import time

N = 100_000

counter = 0
done = [False]
lock = _thread.allocate_lock()


def add_many(use_lock):
    global counter
    for _ in range(N):
        if use_lock:
            with lock:              # 읽기-더하기-쓰기를 한 번에
                counter += 1
        else:
            counter += 1            # 읽기 → 더하기 → 쓰기 사이에 다른 코어가 끼어들 수 있다


def core1(use_lock):
    add_many(use_lock)
    done[0] = True


def main():
    global counter
    for use_lock in (False, True):
        counter = 0
        done[0] = False
        t0 = time.ticks_ms()
        _thread.start_new_thread(core1, (use_lock,))
        add_many(use_lock)
        while not done[0]:
            time.sleep_ms(1)
        dt = time.ticks_diff(time.ticks_ms(), t0)
        print("락 {}: 기대값 {}, 실제 {}, 잃어버린 수 {}, {}ms".format(
            "사용" if use_lock else "없음", 2 * N, counter, 2 * N - counter, dt))
        time.sleep_ms(100)


main()
