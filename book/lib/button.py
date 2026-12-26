# button.py — 보드의 /lib 폴더에 저장
"""디바운싱, 짧게·길게 누르기 판별 기능이 있는 버튼 (6.5절).
내장 풀업 + 버튼은 GND에 연결하는 회로를 가정한다."""
from machine import Pin
import time


class Button:

    def __init__(self, pin_no, debounce_ms=20, long_ms=1000):
        self.pin = Pin(pin_no, Pin.IN, Pin.PULL_UP)
        self.debounce_ms = debounce_ms
        self.long_ms = long_ms

        now = time.ticks_ms()
        self._stable = self._is_down()     # 확정된 상태 (True = 눌림)
        self._last_raw = self._stable
        self._changed_at = now
        self._pressed_at = now
        self._long_fired = False

    def _is_down(self):
        return self.pin.value() == 0       # 액티브 로우 처리는 여기서만

    def update(self):
        """반복문에서 계속 부른다. 'short', 'long', None 중 하나를 돌려준다."""
        now = time.ticks_ms()
        raw = self._is_down()

        # 1) 값이 흔들리는 중 → 시각만 기록
        if raw != self._last_raw:
            self._last_raw = raw
            self._changed_at = now
            return None

        # 2) 확정 상태가 그대로 → 길게 누르기만 검사
        if raw == self._stable:
            if (self._stable and not self._long_fired and
                    time.ticks_diff(now, self._pressed_at) >= self.long_ms):
                self._long_fired = True
                return "long"
            return None

        # 3) 변화가 디바운스 시간만큼 유지되지 않음
        if time.ticks_diff(now, self._changed_at) < self.debounce_ms:
            return None

        # 4) 상태 변화 확정
        self._stable = raw
        if raw:                            # 눌림 확정
            self._pressed_at = now
            self._long_fired = False
            return None
        if not self._long_fired:           # 뗌 확정 (길게 누르기가 아니었으면)
            return "short"
        return None
