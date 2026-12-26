# pio_uart.py — 보드의 /lib 폴더에 저장
"""PIO로 만든 UART 송신·수신 (20.4절). 8N1.

PioUartTx : 한 비트에 8클럭. out으로 데이터 비트를, side-set으로 시작·정지 비트를 낸다.
PioUartRx : 한 비트에 16클럭. 시작 비트를 기다려 비트 가운데에서 8번 읽고, 정지 비트를 확인한다.
            받은 바이트마다 PIO가 IRQ를 올리면 하드 IRQ가 링 버퍼로 옮긴다.
"""
from machine import Pin
import rp2

ERR = 0x1FF                         # 정지 비트 오류 표시 (정상 바이트는 0~0x1FE)


@rp2.asm_pio(sideset_init=rp2.PIO.OUT_HIGH, out_init=rp2.PIO.OUT_HIGH,
             out_shiftdir=rp2.PIO.SHIFT_RIGHT)
def _tx():
    pull()              .side(1) [7]    # 보낼 바이트를 기다리는 동안 선은 HIGH(정지 비트·대기)
    set(x, 7)           .side(0) [7]    # 시작 비트: 8클럭 동안 LOW
    label("bit")
    out(pins, 1)                        # 데이터 비트 하나 (LSB부터)
    jmp(x_dec, "bit")           [6]     # 한 비트 = 1 + 1 + 6 = 8클럭


@rp2.asm_pio(in_shiftdir=rp2.PIO.SHIFT_RIGHT, fifo_join=rp2.PIO.JOIN_RX)
def _rx():
    wrap_target()
    label("start")
    wait(0, pin, 0)                     # 시작 비트(하강 에지)를 기다린다
    set(x, 7)                   [22]    # 1.5비트(24클럭) 뒤 첫 데이터 비트의 가운데
    label("bit")
    in_(pins, 1)                        # 비트 가운데에서 읽는다
    jmp(x_dec, "bit")           [14]    # 한 비트 = 1 + 1 + 14 = 16클럭
    jmp(pin, "good")                    # 정지 비트가 HIGH면 정상
    mov(isr, invert(null))              # 정지 비트 오류: ISR을 모두 1로 (0x1FF로 읽힘)
    wait(1, pin, 0)                     # 선이 HIGH로 돌아올 때까지 기다린다
    label("good")
    push(block)                         # 바이트(또는 오류 표시)를 RX FIFO로
    irq(rel(0))                         # CPU에 알린다 (상태 머신 번호와 같은 IRQ)
    wrap()


class PioUartTx:
    def __init__(self, sm_id, pin_no, baud):
        pin = Pin(pin_no, Pin.OUT, value=1)
        self.sm = rp2.StateMachine(sm_id, _tx, freq=8 * baud, sideset_base=pin, out_base=pin)
        self.sm.active(1)

    def write(self, data):
        for b in data:
            self.sm.put(b)              # FIFO가 꽉 차면 빈자리가 날 때까지 기다린다

    def deinit(self):
        self.sm.active(0)


class PioUartRx:
    def __init__(self, sm_id, pin_no, baud, bufsize=256):
        pin = Pin(pin_no, Pin.IN, Pin.PULL_UP)
        self.buf = bytearray(bufsize)   # 크기는 2의 거듭제곱
        self.mask = bufsize - 1
        self.w = 0                      # 쓸 자리 (IRQ가 바꾼다)
        self.r = 0                      # 읽을 자리 (read가 바꾼다)
        self.errors = 0                 # 정지 비트 오류 수
        self.overflows = 0              # 링 버퍼가 꽉 차서 버린 바이트 수
        self.sm = rp2.StateMachine(sm_id, _rx, freq=16 * baud, in_base=pin, jmp_pin=pin)
        self._cb = self._irq            # 하드 IRQ에서 메모리를 새로 잡지 않게 미리 만든다
        self.sm.irq(self._cb, hard=True)
        self.sm.active(1)

    def _irq(self, sm):
        s = self.sm
        while s.rx_fifo():
            v = s.get(None, 23)         # 비트 31~23만 남긴다: 바이트 << 1, 오류면 0x1FF
            if v == ERR:
                self.errors += 1
                continue
            nw = (self.w + 1) & self.mask
            if nw == self.r:
                self.overflows += 1     # 읽어 가지 않아 버퍼가 꽉 참
                continue
            self.buf[self.w] = v >> 1
            self.w = nw

    def any(self):
        return (self.w - self.r) & self.mask

    def read(self):
        """받아 둔 바이트를 모두 꺼낸다. 없으면 b''."""
        n = self.any()
        out = bytearray(n)
        r = self.r
        for i in range(n):
            out[i] = self.buf[r]
            r = (r + 1) & self.mask
        self.r = r
        return bytes(out)

    def deinit(self):
        self.sm.irq(None)
        self.sm.active(0)
