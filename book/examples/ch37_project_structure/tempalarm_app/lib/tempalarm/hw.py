# tempalarm/hw.py — 피코의 하드웨어를 다루는 부분
from machine import Pin, ADC
import time


class ChipTemp:
    """RP2350 칩 온도 센서 (10.4절)."""

    def __init__(self):
        self.adc = ADC(ADC.CORE_TEMP)

    def read(self):
        v = self.adc.read_u16() * 3.3 / 65535
        return 27 - (v - 0.706) / 0.001721


class Blinker:
    """켜 둔 동안 period_ms 주기로 깜빡이는 LED."""

    def __init__(self, pin_no, period_ms=500):
        self.led = Pin(pin_no, Pin.OUT)
        self.half = period_ms // 2
        self.active = False

    def update(self, now):
        self.led.value(self.active and (now // self.half) % 2)

    def off(self):
        self.active = False
        self.led.off()
