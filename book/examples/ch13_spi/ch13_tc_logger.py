# ch13_tc_logger.py — 써모커플 온도를 SD 카드에 기록한다 (SD는 SPI1, MAX31855는 SPI0)
from machine import SPI, Pin
import time
from max31855 import MAX31855, fault_codes
from sdlog import SDStore, CsvLogger

SD_SCK, SD_MOSI, SD_MISO, SD_CS = 10, 11, 12, 9
TC_SCK, TC_MOSI, TC_MISO, TC_CS = 6, 7, 4, 5
LED = 15
PERIOD_MS = 1000
RETRY_MS = 5000

led = Pin(LED, Pin.OUT, value=0)
tc = MAX31855(SPI(0, sck=Pin(TC_SCK), mosi=Pin(TC_MOSI), miso=Pin(TC_MISO)), TC_CS)
store = SDStore(1, SD_SCK, SD_MOSI, SD_MISO, SD_CS)
log = None
retry_at = time.ticks_ms()
next_ms = time.ticks_ms()
start = time.ticks_ms()

try:
    while True:
        wait = time.ticks_diff(next_ms, time.ticks_ms())
        if wait > 0:
            time.sleep_ms(wait)
        next_ms = time.ticks_add(next_ms, PERIOD_MS)

        # 1) 측정. 고장이면 온도 칸을 비우고 고장 코드를 남긴다
        t, cj, fault = tc.read_all()
        if fault:
            row = f",{cj:.2f},{fault_codes(fault)}"
        else:
            row = f"{t:.2f},{cj:.2f},"
        elapsed = time.ticks_diff(time.ticks_ms(), start) // 1000
        line = f"{elapsed},{row}"
        print(line)

        # 2) 카드가 없으면 RETRY_MS마다 다시 마운트 (13.5절)
        if log is None and time.ticks_diff(time.ticks_ms(), retry_at) >= 0:
            if store.mount():
                try:
                    log = CsvLogger(store, "thermo.csv", "sec,tc_c,cj_c,fault")
                except OSError:
                    store.unmount()
            if log is None:
                retry_at = time.ticks_add(time.ticks_ms(), RETRY_MS)
        if log is None:
            led.toggle()
            continue

        # 3) 기록. 카드 오류가 나면 다시 마운트를 기다린다
        try:
            log.write(line)
            led.value(0)
        except OSError as e:
            print("기록 실패:", e)
            log.close()
            log = None
            store.unmount()
finally:
    if log is not None:
        log.close()
    store.unmount()
