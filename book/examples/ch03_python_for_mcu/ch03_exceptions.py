# ch03_exceptions.py
from machine import Pin
import time
import random

led = Pin("LED", Pin.OUT)


def read_sensor():
    """가끔 통신에 실패하는 센서를 흉내 낸다."""
    if random.random() < 0.3:              # 30% 확률로 실패
        raise OSError("센서 응답 없음")
    return 20 + random.random() * 5


def read_with_retry(retries=3):
    """실패하면 retries번까지 다시 시도한다."""
    for attempt in range(1, retries + 1):
        try:
            return read_sensor()
        except OSError as e:
            print(f"  {attempt}번째 시도 실패: {e}")
            time.sleep_ms(50)
    return None                            # 모두 실패


try:
    for cycle in range(10):
        value = read_with_retry()
        if value is None:
            print(f"[{cycle}] 측정 실패 - 이번 주기는 건너뜀")
            continue
        print(f"[{cycle}] 측정값 {value:.2f}")
        led.toggle()
        time.sleep_ms(500)
finally:
    led.off()                              # 어떻게 끝나든 출력은 끈다
    print("프로그램 종료 - LED 꺼짐")
