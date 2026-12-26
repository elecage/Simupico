# scope/testsig.py — 같은 보드에서 시험 신호를 낸다 (45.1절 배선)
"""UART GP0 : 9600bps, 0.1초마다 "Hi\n"  → 로직 채널 0(GP2)
PWM  GP15: 1kHz, 듀티 30%     → 로직 채널 1(GP3), RC 필터를 거쳐 ADC(GP26)
I2C1 GP11(SCL), GP10(SDA): 0.5초마다 주소 0x38 읽기 → 로직 채널 2(GP4), 3(GP5)
로직 시험 신호의 보내는 핀과 받는 핀은 모두 보드의 GP0~GP15 쪽에 있어 점퍼선이 짧다.
"""
from machine import Pin, PWM, UART, I2C
import asyncio

PWM_PIN, UART_TX, I2C_SDA, I2C_SCL = 15, 0, 10, 11


class TestSignals:
    def __init__(self, freq=1000, duty=0.3, baud=9600):
        self.pwm = PWM(Pin(PWM_PIN), freq=freq, duty_u16=int(duty * 65535))
        self.uart = UART(0, baud, tx=Pin(UART_TX), rx=Pin(UART_TX + 1))   # GP1은 쓰지 않는다
        self.i2c = I2C(1, sda=Pin(I2C_SDA), scl=Pin(I2C_SCL), freq=100_000)
        self.text = b"Hi\n"

    async def run(self):
        k = 0
        while True:
            self.uart.write(self.text)
            if k % 5 == 0:
                try:
                    self.i2c.readfrom(0x38, 1)  # AHT20이 없으면 NACK. 해석 시험에는 그것도 좋다
                except OSError:
                    pass
            k += 1
            await asyncio.sleep_ms(100)
