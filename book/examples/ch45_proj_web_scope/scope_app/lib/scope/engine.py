# scope/engine.py — 수집 → 트리거 → 측정 → 해석 → 화면 데이터를 한 번 도는 부분 (45.6절)
"""하드웨어(adc, la)를 바깥에서 받는다. 보드에서는 AdcDma와 Logic을, PC 시뮬레이터에서는
같은 메서드(start, busy, stop, got)를 가진 가짜 장치를 넣는다.

eng = Engine(cfg, adc, la)
await eng.once()            # 한 번 모으고 처리한다
eng.frame                   # 화면으로 보낼 바이너리 (frame.py의 형식)
eng.info                    # 측정값, 해석 결과, 걸린 시간 (JSON으로 보낸다)
"""
import asyncio
import time
from array import array
from scope import trigger, measure, frame, decode
from scope.config import V_REF, ADC_MAX

N_MAX = 4000                        # 아날로그 화면 하나의 최대 샘플 수 (버퍼는 두 배)
LA_MAX = 32768


def nearest(x, choices):
    return min(choices, key=lambda c: abs(c - x))


class Engine:
    def __init__(self, cfg, adc, la):
        self.cfg = cfg
        self.adc, self.la = adc, la
        self.abuf = array("H", bytes(4 * N_MAX))
        self.lbuf = bytearray(LA_MAX)
        self.seq = 0
        self.frame = b""
        self.info = {}

    async def _wait(self, dev, limit_ms):
        t0 = time.ticks_ms()
        while dev.busy():
            if time.ticks_diff(time.ticks_ms(), t0) > limit_ms:
                return False
            await asyncio.sleep(0.002)
        return True

    async def analog(self):
        c = self.cfg
        n = min(int(c["n"]), N_MAX)
        buf = memoryview(self.abuf)[:2 * n]
        t0 = time.ticks_ms()
        rate = self.adc.start(buf, c["rate"])
        await self._wait(self.adc, int(2000 * n / rate) + 200)
        over = self.adc.stop()
        t1 = time.ticks_ms()
        k = ADC_MAX / V_REF
        start, found = trigger.window(self.abuf, n, c["level"] * k, c["hyst"] * k, c["trig"], c["pre"])
        m = measure.analog(self.abuf, start, n, rate)
        if n >= 1024:
            m["peak"], _ = measure.peak(self.abuf, start, rate)
        cols = min(int(c["cols"]), n)
        flags = (frame.FLAG_TRIG if found else 0) | (frame.FLAG_OVER if over else 0)
        self.seq += 1
        self.frame = frame.header(frame.KIND_ANALOG, flags, cols, self.seq, int(rate), n) + \
            bytes(frame.minmax(self.abuf, start, n, cols))
        self.info = {"seq": self.seq, "mode": "analog", "rate": rate, "trig": found, "over": over,
                     "meas": m, "cap_ms": time.ticks_diff(t1, t0),
                     "proc_ms": time.ticks_diff(time.ticks_ms(), t1)}

    async def logic(self):
        c = self.cfg
        n = min(int(c["la_n"]), LA_MAX) & ~3
        buf = memoryview(self.lbuf)[:n]
        trig = c["la_trig_ch"] if 0 <= c["la_trig_ch"] <= 7 else None
        t0 = time.ticks_ms()
        rate = self.la.start(buf, c["la_rate"], trig, c["la_trig"])
        done = await self._wait(self.la, int(1000 * n / rate) + 1000)  # 트리거를 1초까지 기다린다
        got = n if done else self.la.got(n)
        stall = self.la.stop()
        t1 = time.ticks_ms()
        info = {"seq": self.seq, "mode": "logic", "rate": rate, "trig": trig is not None and got > 0,
                "got": got, "over": stall, "cap_ms": time.ticks_diff(t1, t0)}
        if got < 64:                # 트리거를 못 만났다. 앞 화면을 그대로 둔다
            info["proc_ms"] = 0
            self.info = info
            return
        lb = self.lbuf if got == LA_MAX else memoryview(self.lbuf)[:got]
        baud = c["baud"] or decode.auto_baud(lb, c["uart_ch"], rate)
        info["baud"] = baud
        if baud and rate >= 4 * baud:           # 비트 하나에 샘플이 4개 이상이어야 읽는다
            info["uart"] = [b for _, b in decode.uart(lb, c["uart_ch"], rate, baud)]
        info["i2c"] = decode.text(decode.i2c(lb, c["i2c_sda"], c["i2c_scl"]))
        cols = min(int(c["cols"]), got)
        self.seq += 1
        flags = (frame.FLAG_TRIG if info["trig"] else 0) | (frame.FLAG_OVER if stall else 0)
        info["seq"] = self.seq
        self.frame = frame.header(frame.KIND_LOGIC, flags, cols, self.seq, int(rate), got) + \
            bytes(frame.logic(lb, 0, got, cols))
        info["proc_ms"] = time.ticks_diff(time.ticks_ms(), t1)
        self.info = info

    async def once(self):
        if self.cfg["mode"] == "logic":
            await self.logic()
        else:
            await self.analog()
