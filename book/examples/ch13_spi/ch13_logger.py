# ch13_logger.py — 전원 차단과 카드 분리에 대비한 온도 기록 장치
from machine import Pin, I2C, RTC
import time
import chipsensor
from sdlog import SDStore, CsvLogger

SCK, MOSI, MISO, CS = 10, 11, 12, 9
LED = 15
PERIOD_MS = 1000          # 기록 주기
FLUSH_EVERY = 1           # 몇 줄마다 확정할지 (13.5절의 ②)
RETRY_MS = 5000           # 카드가 없을 때 다시 시도하는 간격

led = Pin(LED, Pin.OUT, value=0)

# 12장의 DS3231이 있으면 내부 RTC의 시각을 맞춘다 (초 경계 맞추기는 12.7절)
try:
    import ds3231
    ext = ds3231.DS3231(I2C(0, scl=Pin(21), sda=Pin(20)))
    if not ext.lost_power():
        RTC().datetime(ext.datetime())
        print("DS3231의 시각으로 맞춤")
except (ImportError, OSError):
    print("DS3231 없음: 내부 RTC의 시각으로 기록")


def file_name(t):
    return "log_%04d%02d%02d.csv" % t[:3]       # 예: log_20261016.csv


def make_line(t):
    return "%04d-%02d-%02d %02d:%02d:%02d,%.2f" % (t[:6] + (chipsensor.read_temp(),))


def open_log(t):
    """오늘 날짜의 파일을 연다. 실패하면 마운트를 해제하고 None을 돌려준다."""
    try:
        return CsvLogger(store, file_name(t), "time,temp_c", FLUSH_EVERY)
    except OSError as e:
        print("파일 열기 실패:", e)
        store.unmount()
        return None


store = SDStore(1, SCK, MOSI, MISO, CS)
log = None
retry_at = time.ticks_ms()
next_ms = time.ticks_ms()

try:
    while True:
        # 1) 다음 기록 시각까지 기다린다 (주기가 밀리지 않게 목표 시각을 더해 간다)
        wait = time.ticks_diff(next_ms, time.ticks_ms())
        if wait > 0:
            time.sleep_ms(wait)
        elif wait < -PERIOD_MS:                  # 카드 초기화 등으로 많이 밀렸으면 지금부터 다시
            next_ms = time.ticks_ms()
        next_ms = time.ticks_add(next_ms, PERIOD_MS)
        t = time.localtime()

        # 2) 카드가 없으면 RETRY_MS마다 마운트를 다시 시도한다
        if log is None and time.ticks_diff(time.ticks_ms(), retry_at) >= 0:
            if store.mount():
                log = open_log(t)
            if log is None:
                retry_at = time.ticks_add(time.ticks_ms(), RETRY_MS)
            else:
                print("기록 시작:", log.path)

        # 3) 날짜가 바뀌면 새 파일로
        if log is not None and not log.path.endswith(file_name(t)):
            log.close()
            log = open_log(t)

        if log is None:
            led.toggle()                         # 카드 없음: LED 깜빡임
            continue
        led.value(0)

        # 4) 한 줄 기록. 카드 오류가 나면 파일을 버리고 다시 마운트를 기다린다
        line = make_line(t)
        try:
            log.write(line)
            print(line)
        except OSError as e:
            print("기록 실패:", e)
            log.close()
            log = None
            store.unmount()
            retry_at = time.ticks_add(time.ticks_ms(), RETRY_MS)
finally:
    if log is not None:
        log.close()                              # Thonny의 정지 버튼(Ctrl+C)에도 파일을 닫는다
    store.unmount()
    led.value(0)
