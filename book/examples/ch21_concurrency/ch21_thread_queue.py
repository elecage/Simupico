# ch21_thread_queue.py — 코어 1이 1kHz로 측정하고, 코어 0이 모아서 처리한다
from machine import ADC
import _thread
import array
import time

POT_PIN = 26
SAMPLE_US = 1000                    # 1kHz
SIZE = 256                          # 링 버퍼 칸 수 (코어 0이 0.25초 안에 꺼내면 넘치지 않는다)

buf = array.array("H", [0] * SIZE)
state = {"w": 0, "r": 0, "dropped": 0, "run": True, "done": False}
lock = _thread.allocate_lock()


def producer():
    adc = ADC(POT_PIN)
    t_next = time.ticks_us()
    while state["run"]:
        t_next = time.ticks_add(t_next, SAMPLE_US)
        v = adc.read_u16()
        with lock:                              # 락 안에서는 칸 하나만 쓰고 바로 나온다
            nw = (state["w"] + 1) % SIZE
            if nw == state["r"]:
                state["dropped"] += 1           # 코어 0이 늦어 버퍼가 꽉 참
            else:
                buf[state["w"]] = v
                state["w"] = nw
        while time.ticks_diff(t_next, time.ticks_us()) > 0:
            pass                                # 코어 1은 측정만 하므로 바쁘게 기다려도 된다
    state["done"] = True


def take_all(out):
    """버퍼에 쌓인 값을 out으로 옮기고 개수를 돌려준다."""
    n = 0
    with lock:
        r, w = state["r"], state["w"]
        while r != w:
            out[n] = buf[r]
            r = (r + 1) % SIZE
            n += 1
        state["r"] = r
    return n


def main():
    work = array.array("H", [0] * SIZE)
    total = 0
    _thread.start_new_thread(producer, ())
    try:
        for _ in range(10):
            time.sleep_ms(200)                  # 코어 0은 다른 일(통신, 화면)을 한다고 생각한다
            n = take_all(work)
            total += n
            if n:
                avg = sum(work[i] for i in range(n)) / n
                print("받은 샘플 {}개, 평균 {:.0f}, 버린 샘플 {}".format(n, avg, state["dropped"]))
    finally:
        state["run"] = False
        while not state["done"]:                # 코어 1이 반복문을 끝낼 때까지 기다린다
            time.sleep_ms(1)
        print("2초 동안 {}개 (기대값 약 2000개)".format(total))


main()      # 변수를 함수 안에 두어, 코어 1이 도는 동안 전역 변수가 새로 생기지 않게 한다
