# ch23_recover.py — 다시 시도 → 다시 초기화 → 안전 상태 → 재시작 순서로 복구한다
import bootstate
from machine import Pin
import time
import random

LED_PIN = 15
RETRIES = 3                         # 같은 읽기를 다시 시도하는 횟수
MAX_REINIT = 2                      # 센서를 다시 초기화하는 횟수
MAX_CRASHES = 3                     # 연속 재시작이 이만큼이면 안전 모드

led = Pin(LED_PIN, Pin.OUT)


class FlakySensor:
    """가끔 실패하고, 드물게 다시 초기화해야만 살아나는 센서를 흉내 낸다."""

    def __init__(self):
        self.stuck = False

    def init(self):
        self.stuck = False          # 실제로는 I2C 버스 복구(12장)와 센서 설정을 다시 한다

    def read(self):
        if self.stuck or random.random() < 0.03:
            self.stuck = self.stuck or random.random() < 0.3
            raise OSError(5)
        return 20 + random.random() * 5


def read_with_retry(sensor):
    for i in range(RETRIES):
        try:
            return sensor.read()
        except OSError:
            time.sleep_ms(10 * (i + 1))     # 조금씩 더 기다렸다가 다시
    raise OSError("센서 응답 없음")


def safe_state():
    led.off()                       # 실제 장비: 모터 정지, 히터 끔, 밸브 닫음


def run():
    sensor = FlakySensor()
    sensor.init()
    reinit = 0
    n = 0
    while True:
        try:
            t = read_with_retry(sensor)
            reinit = 0
        except OSError as e:
            reinit += 1
            print("읽기 실패 → 다시 초기화", reinit)
            if reinit > MAX_REINIT:
                raise                       # 이 단계에서 해결할 수 없음: 위로 넘긴다
            sensor.init()
            continue
        n += 1
        led.value(t > 23)
        if n % 25 == 0:
            print(n, "온도 {:.1f}".format(t))
            bootstate.clear_crashes()       # 한동안 잘 돌았으면 연속 재시작 횟수를 지운다
        time.sleep_ms(100)


print("부팅 이유:", bootstate.reason, "/ 연속 비정상 재시작:", bootstate.crashes())
if bootstate.crashes() >= MAX_CRASHES:
    safe_state()
    print("안전 모드: 같은 문제로 계속 재시작해 멈춥니다. 점검이 필요합니다")
else:
    try:
        run()
    except KeyboardInterrupt:
        safe_state()                        # Ctrl-C로 멈출 때는 재시작하지 않는다
    except Exception as e:
        safe_state()
        print("복구할 수 없는 오류:", repr(e), "→ 3초 뒤 재시작")
        time.sleep(3)
        bootstate.reset(crash=True)
