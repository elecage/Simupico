# ultrasonic.py — 보드의 /lib 폴더에 저장
"""HC-SR04 계열 초음파 거리 센서 (15장).

HCSR04          time_pulse_us()로 에코 펄스 폭을 잰다. 측정하는 동안 프로그램이 멈춘다 (15.3절)
DistanceFilter  범위 밖 값을 버리고 최근 값들의 중앙값을 낸다 (15.5절)
HCSR04IRQ       에코 핀 인터럽트로 펄스 폭을 잰다. 측정하는 동안 다른 일을 할 수 있다 (15.6절)
"""
from machine import Pin, time_pulse_us
import time
from filters import Median

TIMEOUT_US = 30_000         # 30ms. 약 5m 왕복 시간. 이보다 길면 범위 밖으로 본다
MIN_INTERVAL_MS = 60        # 데이터시트가 권장하는 측정 간격

# pulse_us()가 돌려주는 실패 값
BUSY = -3                   # 에코 핀이 아직 HIGH (앞 측정의 에코가 끝나지 않음)
NO_START = -2               # 시간 안에 에코가 시작되지 않음 (배선, 전원)
TOO_LONG = -1               # 에코가 시간 안에 끝나지 않음 (범위 밖)


def sound_speed(temp_c=20.0):
    """기온(°C)에 따른 공기 중 음속(m/s)."""
    return 331.3 + 0.606 * temp_c


def us_to_cm(echo_us, temp_c=20.0):
    """에코 펄스 폭(µs)을 거리(cm)로 바꾼다.

    거리 = 시간 × 음속 ÷ 2. µs와 m/s를 cm로 맞추면 echo_us × 음속 ÷ 20,000
    """
    return echo_us * sound_speed(temp_c) / 20_000


class HCSR04:
    def __init__(self, trig, echo, timeout_us=TIMEOUT_US):
        self.trig = Pin(trig, Pin.OUT, value=0)
        self.echo = Pin(echo, Pin.IN)
        self.timeout_us = timeout_us
        self.last_ms = time.ticks_add(time.ticks_ms(), -MIN_INTERVAL_MS)

    def pulse_us(self):
        """한 번 측정해 에코 펄스 폭(µs)을 돌려준다. 실패하면 음수."""
        wait = MIN_INTERVAL_MS - time.ticks_diff(time.ticks_ms(), self.last_ms)
        if wait > 0:
            time.sleep_ms(wait)                 # 앞 측정의 메아리가 사라질 때까지
        self.last_ms = time.ticks_ms()
        if self.echo.value():
            return BUSY
        self.trig.value(1)                      # 10µs 이상의 트리거 펄스
        time.sleep_us(10)
        self.trig.value(0)
        return time_pulse_us(self.echo, 1, self.timeout_us)

    def distance_cm(self, temp_c=20.0):
        """거리(cm). 측정에 실패하면 None."""
        t = self.pulse_us()
        if t < 0:
            return None
        return us_to_cm(t, temp_c)


class DistanceFilter:
    """범위 밖 값을 버리고 최근 n개의 중앙값을 돌려준다.

    update(d): d는 측정한 거리(cm), 실패했으면 None.
    한두 번의 실패는 직전 값을 유지하고, max_miss번 연속으로 실패하면
    None(측정 범위 안에 물체가 없음)을 돌려준다.
    """

    def __init__(self, n=5, min_cm=2, max_cm=400, max_miss=3):
        self.n = n
        self.min_cm = min_cm
        self.max_cm = max_cm
        self.max_miss = max_miss
        self.median = Median(n)
        self.miss = 0
        self.value = None

    def update(self, d):
        if d is None or not (self.min_cm <= d <= self.max_cm):
            self.miss += 1
            if self.miss >= self.max_miss:
                self.median = Median(self.n)    # 오래된 값을 버리고 새로 시작
                self.value = None
            return self.value
        self.miss = 0
        self.value = self.median.update(d)
        return self.value


class HCSR04IRQ:
    """에코 핀의 상승·하강 엣지 인터럽트로 펄스 폭을 잰다.

    start()로 측정을 시작하고, 반복문에서 result()를 확인한다.
    result(): 측정 중이면 None, 끝났으면 펄스 폭(µs), 실패하면 음수.
    """

    def __init__(self, trig, echo, timeout_us=TIMEOUT_US):
        self.trig = Pin(trig, Pin.OUT, value=0)
        self.echo = Pin(echo, Pin.IN)
        self.timeout_us = timeout_us
        self.t_start = 0            # 트리거를 보낸 시각
        self.t_rise = 0             # 에코가 올라간 시각 (ISR이 기록)
        self.risen = False          # 이번 측정에서 에코가 올라갔는가
        self.width = 0              # 에코 폭 (ISR이 기록)
        self.done = True
        self.echo.irq(self._isr, Pin.IRQ_RISING | Pin.IRQ_FALLING, hard=True)

    def _isr(self, pin):
        t = time.ticks_us()                     # 하드 ISR: 메모리를 할당하지 않는 일만
        if pin.value():
            self.t_rise = t
            self.risen = True
        elif self.risen:
            self.width = time.ticks_diff(t, self.t_rise)
            self.done = True

    def start(self):
        """측정을 시작한다. 앞 측정의 에코가 남아 있으면 False."""
        if self.echo.value():
            return False
        self.risen = False
        self.done = False
        self.t_start = time.ticks_us()
        self.trig.value(1)
        time.sleep_us(10)
        self.trig.value(0)
        return True

    def result(self):
        if self.done:
            return self.width
        waited = time.ticks_diff(time.ticks_us(), self.t_start)
        if waited > 2 * self.timeout_us:
            self.done = True
            self.width = TOO_LONG if self.risen else NO_START
            return self.width
        return None
