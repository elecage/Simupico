# scope/adcdma.py — ADC가 정해진 간격으로 변환하고, DMA가 결과를 메모리로 옮긴다 (45.2절)
"""CPU는 시작과 끝만 관여한다. 그동안 Wi-Fi, gc, 웹 서버가 돌아도 샘플 간격은 흔들리지 않는다.

a = AdcDma(26)                      # GP26(ADC0)
buf = array.array("H", bytes(2 * 4000))
a.start(buf, 500_000)               # 바로 돌아온다
while a.busy(): await asyncio.sleep_ms(1)
a.stop()                            # buf에 12비트 값(0~4095)

레지스터 주소는 RP2350 데이터시트 12.4절(ADC), pico-sdk의 hardware/regs/adc.h, dreq.h
"""
from machine import ADC, mem32
import rp2

ADC_BASE = 0x400A0000               # RP2350 (RP2040은 0x4004C000)
CS, FCS, FIFO, DIV = ADC_BASE + 0x00, ADC_BASE + 0x08, ADC_BASE + 0x0C, ADC_BASE + 0x10
CS_EN = 1 << 0
CS_START_MANY = 1 << 3
FCS_EN = 1 << 0                     # 결과를 FIFO에 넣는다
FCS_DREQ_EN = 1 << 3                # FIFO에 값이 있으면 DMA에 요청 신호를 보낸다
FCS_UNDER, FCS_OVER = 1 << 10, 1 << 11
FCS_LEVEL = 0xF << 16
DREQ_ADC = 48                       # RP2350 (RP2040은 36)
ADC_CLK = 48_000_000                # ADC 클럭. 변환 하나에 96클럭 → 최대 500kS/s
FIRST_PIN = 26                      # GP26 = ADC0


class AdcDma:
    def __init__(self, pin=26):
        ADC(pin)                    # 핀을 ADC용으로 설정하고 ADC를 켠다 (디지털 입력 끔)
        self.ch = pin - FIRST_PIN
        self.dma = rp2.DMA()
        self.rate = 0

    @staticmethod
    def divider(rate):
        """샘플 간격 = (1 + INT + FRAC/256) ADC 클럭. 실제 샘플 속도도 돌려준다."""
        d = ADC_CLK / rate - 1
        if d < 95:
            d = 0                   # 0이면 쉬지 않고 변환한다 (96클럭마다, 500kS/s)
        i = int(d)
        f = int((d - i) * 256 + 0.5)
        if f == 256:
            i, f = i + 1, 0
        real = ADC_CLK / (96 if i == 0 else 1 + i + f / 256)
        return (i << 8) | f, real

    def _drain(self):
        mem32[CS] = CS_EN | (self.ch << 12)             # 연속 변환을 멈춘다
        while mem32[FCS] & FCS_LEVEL:                   # FIFO에 남은 값을 버린다
            mem32[FIFO]
        mem32[FCS] = FCS_UNDER | FCS_OVER               # 1을 써서 지운다

    def start(self, buf, rate):
        self._drain()
        div, self.rate = self.divider(rate)
        mem32[DIV] = div
        mem32[FCS] = FCS_EN | FCS_DREQ_EN | (1 << 24)   # 값이 1개 쌓이면 요청 (THRESH = 1)
        ctrl = self.dma.pack_ctrl(size=1, inc_read=False, inc_write=True, treq_sel=DREQ_ADC)
        self.dma.config(read=FIFO, write=buf, count=len(buf), ctrl=ctrl, trigger=True)
        mem32[CS] = CS_EN | (self.ch << 12) | CS_START_MANY      # 변환 시작
        return self.rate

    def busy(self):
        return self.dma.active()

    def stop(self):
        """다 모았거나 중간에 그만둘 때. 넘친 적이 있으면 True."""
        self.dma.active(0)
        over = bool(mem32[FCS] & FCS_OVER)
        self._drain()
        mem32[FCS] = 0
        return over

    def close(self):
        self.stop()
        self.dma.close()
