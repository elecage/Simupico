# scope/logic.py — PIO가 핀 8개를 정해진 간격으로 읽고, DMA가 메모리로 옮기는 로직 분석기 (45.4절)
"""la = Logic(base=2)                              # GP2~GP9 = 채널 0~7
buf = bytearray(16384)                           # 샘플 하나 = 1바이트 (비트 k = 채널 k)
la.start(buf, 1_000_000, trig_ch=1, edge="fall") # 채널 1이 떨어질 때부터 모은다
while la.busy(): await asyncio.sleep_ms(1)
la.stop()

PIO의 in 명령 하나가 샘플 하나이다. 상태 머신 클럭 = 샘플 속도.
"""
from machine import Pin, mem32
import rp2

DREQ_PIO0_RX0 = 4                   # RP2350, RP2040 같다. PIO0 상태 머신 k의 RX FIFO = 4 + k
PIO0_FDEBUG = 0x50200000 + 0x08     # 비트 k: 상태 머신 k가 RX FIFO가 가득 차서 멈춘 적이 있다 (1을 써서 지운다)


def _program(trig, edge):
    """trig: 트리거 채널(0~7) 또는 None. 트리거를 기다리는 명령은 wrap 밖에 두어 한 번만 실행한다."""
    if trig is None:
        @rp2.asm_pio(in_shiftdir=rp2.PIO.SHIFT_RIGHT, autopush=True, push_thresh=32,
                     fifo_join=rp2.PIO.JOIN_RX)
        def la():
            wrap_target()
            in_(pins, 8)            # 핀 8개 → 입력 시프트 레지스터. 32비트(샘플 4개)가 차면 FIFO로
            wrap()
        return la
    first, second = (0, 1) if edge == "rise" else (1, 0)

    @rp2.asm_pio(in_shiftdir=rp2.PIO.SHIFT_RIGHT, autopush=True, push_thresh=32,
                 fifo_join=rp2.PIO.JOIN_RX)
    def la_trig():
        wait(first, pin, trig)      # 반대 레벨이 되기를 기다렸다가
        wait(second, pin, trig)     # 원하는 레벨이 되는 순간 (에지)
        wrap_target()
        in_(pins, 8)
        wrap()
    return la_trig


class Logic:
    def __init__(self, base=2, sm_id=0):
        self.base = base
        self.sm_id = sm_id          # PIO0의 상태 머신 0~3
        for k in range(8):
            Pin(base + k, Pin.IN)   # RP2350은 리셋 뒤 핀 입력이 꺼져 있다. in_base만으로는 PIO가 읽지 못한다
        self.dma = rp2.DMA()
        self.sm = None
        self.prog = None
        self.rate = 0

    def start(self, buf, rate, trig_ch=None, edge="fall"):
        """len(buf)는 4의 배수. 트리거가 있으면 트리거 순간부터 모은다."""
        self.stop()
        prog = _program(trig_ch, edge)
        self.prog = prog
        mem32[PIO0_FDEBUG] = 1 << self.sm_id
        self.sm = rp2.StateMachine(self.sm_id, prog, freq=rate, in_base=Pin(self.base))
        self.rate = rate
        ctrl = self.dma.pack_ctrl(size=2, inc_read=False, inc_write=True,
                                  treq_sel=DREQ_PIO0_RX0 + self.sm_id)
        self.dma.config(read=self.sm, write=buf, count=len(buf) // 4, ctrl=ctrl, trigger=True)
        self.sm.active(1)           # DMA를 먼저 켜 두고 상태 머신을 시작한다
        return rate

    def busy(self):
        return self.dma.active()

    def got(self, n):
        """지금까지 채운 바이트 수 (트리거를 못 만나 중간에 멈췄을 때)."""
        return n - self.dma.count * 4

    def stop(self):
        """멈추고, 상태 머신이 FIFO 때문에 멈춘 적이 있으면 True."""
        if self.sm is None:
            return False
        self.sm.active(0)
        self.dma.active(0)
        rp2.PIO(0).remove_program(self.prog)    # 올린 프로그램만 지운다 (다음에 다른 트리거 프로그램)
        self.sm = None
        return bool(mem32[PIO0_FDEBUG] & (1 << self.sm_id))
