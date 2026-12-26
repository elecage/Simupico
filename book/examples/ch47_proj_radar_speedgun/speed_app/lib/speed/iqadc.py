# speed/iqadc.py — ADC가 GP26(I)과 GP27(Q)을 번갈아 변환하고 DMA가 옮긴다 (47.3절)
"""45장의 AdcDma에 라운드로빈(RROBIN)을 더했다. buf에는 I, Q, I, Q, … 순서로 쌓인다.

adc = IqAdc()
buf = array.array("H", bytes(4 * 8192))     # I/Q 8192쌍
adc.start(buf, 64000)                        # 두 채널 합 64kS/s → 채널마다 32kS/s
while adc.busy(): ...
adc.stop()

Q는 I보다 변환 하나(1/64000초 = 15.6µs) 늦게 잰다. 이 차이는 doppler.py가 보정한다.
"""
from machine import ADC, mem32
import rp2

ADC_BASE = 0x400A0000               # RP2350 (45장)
CS, FCS, FIFO, DIV = ADC_BASE + 0x00, ADC_BASE + 0x08, ADC_BASE + 0x0C, ADC_BASE + 0x10
CS_EN, CS_START_MANY = 1 << 0, 1 << 3
RROBIN = 0b11 << 16                 # 채널 0(GP26), 1(GP27)을 차례로
FCS_EN, FCS_DREQ_EN = 1 << 0, 1 << 3
FCS_UNDER, FCS_OVER = 1 << 10, 1 << 11
FCS_LEVEL = 0xF << 16
DREQ_ADC = 48
ADC_CLK = 48_000_000


class IqAdc:
    def __init__(self):
        ADC(26)                     # 두 핀을 ADC용으로 (디지털 입력 끔)
        ADC(27)
        self.dma = rp2.DMA()
        self.rate = 0

    def _drain(self):
        mem32[CS] = CS_EN               # 연속 변환과 라운드로빈을 멈추고 채널 0으로
        while mem32[FCS] & FCS_LEVEL:
            mem32[FIFO]
        mem32[FCS] = FCS_UNDER | FCS_OVER

    def start(self, buf, rate):
        """rate: 두 채널을 합한 변환 속도. 실제 속도를 돌려준다."""
        self._drain()
        d = max(ADC_CLK / rate - 1, 95)
        i = int(d)
        f = int((d - i) * 256 + 0.5) & 0xFF
        mem32[DIV] = (i << 8) | f
        self.rate = ADC_CLK / (1 + i + f / 256)
        mem32[FCS] = FCS_EN | FCS_DREQ_EN | (1 << 24)
        ctrl = self.dma.pack_ctrl(size=1, inc_read=False, inc_write=True, treq_sel=DREQ_ADC)
        self.dma.config(read=FIFO, write=buf, count=len(buf), ctrl=ctrl, trigger=True)
        mem32[CS] = CS_EN | RROBIN | CS_START_MANY      # AINSEL = 0에서 시작: I가 먼저
        return self.rate

    def busy(self):
        return self.dma.active()

    def stop(self):
        self.dma.active(0)
        over = bool(mem32[FCS] & FCS_OVER)
        self._drain()
        mem32[FCS] = 0
        return over
