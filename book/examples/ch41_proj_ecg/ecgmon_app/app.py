# app.py — 심전도 측정기: 샘플링(타이머) → 거르기·R파 검출 → OLED·LED·UDP
# 전극을 붙인 동안에는 보조배터리로만 켠다 (41.1절)
from machine import ADC, Pin, I2C, WDT
import array
import micropython
import network
import socket
import time
import ssd1306                                  # 14장 (mip)
import wifi                                     # 24장
from hangulfont import HangulFont               # 14장
from sampler import Sampler                     # 30장
from settings import Settings, load_secrets     # 28장
from ecg import Cleaner, QRSDetector, HeartRate # 41장
from ecgmon import packet
from ecgmon.screen import Screen

micropython.alloc_emergency_exception_buf(100)
FS, N = 250, 50                                 # 0.2초(50개)마다 버퍼 하나 = 패킷 하나
ECG_PIN, LO_P_PIN, LO_M_PIN, LED_PIN = 26, 18, 19, 15
WDT_MS = 2000
SETTLE = 5                                      # 전극을 붙인 뒤 1초(버퍼 5개) 기다린다
DEFAULTS = {
    "pc_ip": "192.168.0.10",                    # 그래프를 그릴 PC의 주소
    "port": 5007,
    "mains": 60,                                # 전원 주파수 (우리나라 60Hz)
}

cfg = Settings("/settings.json", DEFAULTS)
ecg = ADC(ECG_PIN)
lo_p = Pin(LO_P_PIN, Pin.IN)                    # 전극이 떨어지면 1 (AD8232 LOD+)
lo_m = Pin(LO_M_PIN, Pin.IN)                    # (LOD-)
led = Pin(LED_PIN, Pin.OUT)


OFF = -1                                        # 전극이 떨어진 샘플의 표시 (ADC 값은 0~4095)


def read1(buf, k):                              # 타이머 인터럽트 안: 할당하지 않는다
    if lo_p.value() or lo_m.value():            # 샘플마다 전극 떨어짐을 함께 본다
        buf[k] = OFF
    else:
        buf[k] = ecg.read_u16() >> 4


class Link:
    """Wi-Fi가 없어도 측정은 계속한다. 끊기면 10초마다 다시 연결을 시작만 하고 기다리지 않는다."""

    def __init__(self, sec):
        self.sec = sec
        self.wlan = network.WLAN(network.WLAN.IF_STA)
        self.sock = socket.socket(socket.AF_INET, socket.SOCK_DGRAM)
        self.addr = None
        self.t_try = time.ticks_ms()

    def start(self):
        try:
            wifi.connect(self.sec["ssid"], self.sec["password"], timeout_ms=10_000)
        except Exception as e:                  # WifiError, OSError: 측정은 그대로 시작한다
            print("Wi-Fi 없이 시작:", e)

    @property
    def ok(self):
        return self.wlan.isconnected()

    def send(self, data):
        if self.ok:
            try:
                if self.addr is None:
                    self.addr = socket.getaddrinfo(cfg["pc_ip"], cfg["port"])[0][-1]
                self.sock.sendto(data, self.addr)
            except OSError:
                pass                            # 한 패킷을 잃는다. PC가 번호로 센다
        elif time.ticks_diff(time.ticks_ms(), self.t_try) > 10_000:
            self.t_try = time.ticks_ms()
            self.wlan.connect(self.sec["ssid"], self.sec["password"])   # 시작만 한다 (막지 않는다)


def run():
    i2c = I2C(0, sda=Pin(20), scl=Pin(21), freq=400_000)
    screen = Screen(ssd1306.SSD1306_I2C(128, 64, i2c), HangulFont("/fonts/galmuri11.hgf"))
    screen.header(None, "연결 중")
    screen.message("Wi-Fi 연결 중")
    screen.show()
    link = Link(load_secrets())
    link.start()

    clean = Cleaner(FS, cfg["mains"])
    qrs = QRSDetector(FS)
    hr = HeartRate(FS)
    out = array.array("h", bytes(2 * N))        # 거른 샘플 (패킷과 화면에 쓴다)
    s = Sampler(read1, channels=1, n=N, rate=FS, hard=True)
    s.start()
    wdt = WDT(timeout=WDT_MS)
    seq = 0
    n0 = 0                                      # 이번 버퍼의 첫 샘플 번호 (측정 시작부터 센다)
    base = 0                                    # 검출기를 새로 시작한 때의 샘플 번호
    settle = 1                                  # 전극을 붙인 뒤 기다릴 버퍼 수 (처음에는 바로 시작)
    was_off = False
    t_led = 0
    while True:
        buf = s.get()
        if buf is None:
            if t_led and time.ticks_diff(time.ticks_ms(), t_led) > 100:
                led.off()
                t_led = 0
            time.sleep_ms(2)
            continue
        wdt.feed()
        off = min(buf) == OFF                   # 버퍼 안의 한 샘플이라도 떨어졌으면 (array는 in을 지원하지 않는다)
        rs = []
        if off:
            for i in range(N):
                out[i] = 0
            if not was_off:
                screen.message("전극 확인")
                hr.clear()                      # 옛 심박수를 계속 보여 주지 않는다
            settle = SETTLE
        elif settle:                            # 다시 붙인 직후: 모듈의 출력이 자리 잡을 때까지 기다린다
            settle -= 1
            for i in range(N):
                out[i] = 0
            if settle == 0:
                clean.reset(buf[-1])            # 필터와 검출기를 새로 시작한다
                qrs.reset()
                hr.clear()
                base = n0 + N                   # 다음 버퍼의 첫 샘플부터 검출기에 넣는다
                screen.message("")
            else:
                screen.message("안정 중")
        else:
            for i in range(N):
                v = buf[i]
                out[i] = int(clean(v))
                if qrs(v):
                    hr.beat(qrs.last_r)
                    rs.append(base + qrs.last_r)    # R파는 이 버퍼 앞쪽(지난 버퍼)에 있을 수도 있다
                    led.on()
                    t_led = time.ticks_ms()
            screen.wave(out)
        was_off = off
        bpm = hr.bpm(qrs.n)                     # 2초 넘게 R파가 없으면 None
        bpm = int(bpm + 0.5) if bpm else 0
        screen.header(bpm, "전극" if off else ("Wi-Fi" if link.ok else "-"))
        screen.show()
        link.send(packet.pack(seq, packet.LEADS_OFF if off else 0, bpm, n0, rs, out))
        seq += 1
        n0 += N
        if s.overruns:
            print("처리가 늦어 버퍼를 놓침:", s.overruns)
            s.overruns = 0
