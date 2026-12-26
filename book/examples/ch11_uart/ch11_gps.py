# ch11_gps.py — NMEA 문장에서 시각·위치·위성 수 추출 (체크섬 검사, 끊김 감지)
from machine import UART, Pin
import time
from linereader import LineReader

GPS_BAUD = 9600
TX_PIN, RX_PIN = 0, 1      # GP0 → GPS RX, GP1 ← GPS TX
NO_DATA_MS = 3000          # 이 시간 동안 문장이 하나도 없으면 연결 끊김으로 판단
KST_OFFSET_S = 9 * 3600    # 한국 표준시 = UTC + 9시간

SIMULATE = False           # GPS 모듈이 없으면 True로 바꾸고 GP4 → GP1 점퍼선 연결
SIM_TX, SIM_RX = 4, 5

gps = UART(0, baudrate=GPS_BAUD, tx=Pin(TX_PIN), rx=Pin(RX_PIN), rxbuf=1024)
reader = LineReader(gps, max_len=100)       # NMEA 문장은 최대 82글자


def checksum_ok(line):
    """'$'와 '*' 사이 글자들의 XOR 값이 '*' 뒤 두 자리 16진수와 같은지 검사한다."""
    star = line.find(b"*")
    if line[:1] != b"$" or star < 0 or len(line) < star + 3:
        return False
    calc = 0
    for b in line[1:star]:
        calc ^= b
    try:
        return calc == int(line[star + 1:star + 3].decode(), 16)
    except ValueError:
        return False


def to_degrees(value, hemi):
    """'3727.6000'(도+분) → 37.46(도). 남위·서경이면 음수."""
    if not value:
        return None
    dot = value.find(".")
    deg = int(value[:dot - 2])
    minutes = float(value[dot - 2:])
    d = deg + minutes / 60
    return -d if hemi in ("S", "W") else d


def utc_to_kst(hhmmss, ddmmyy):
    """UTC 시각·날짜 문자열 → 한국 시각 (년, 월, 일, 시, 분, 초)."""
    t = (2000 + int(ddmmyy[4:6]), int(ddmmyy[2:4]), int(ddmmyy[0:2]),
         int(hhmmss[0:2]), int(hhmmss[2:4]), int(hhmmss[4:6]), 0, 0)
    return time.localtime(time.mktime(t) + KST_OFFSET_S)[:6]


state = {"valid": False, "lat": None, "lon": None, "sats": 0, "alt": None}


def handle(text):
    """체크섬이 맞는 문장 하나를 해석한다. RMC 문장이면 결과를 출력한다."""
    f = text[1:text.find("*")].split(",")
    kind = f[0][2:]                     # GPRMC, GNRMC → RMC
    if kind == "GGA" and len(f) > 9:
        state["sats"] = int(f[7] or 0)
        state["alt"] = float(f[9]) if f[9] else None
    elif kind == "RMC" and len(f) > 9:
        state["valid"] = f[2] == "A"
        if not (f[1] and f[9]):
            print("시각 정보 없음 (위성 신호를 찾는 중)")
            return
        y, mo, d, h, mi, s = utc_to_kst(f[1], f[9])
        stamp = f"{y}-{mo:02d}-{d:02d} {h:02d}:{mi:02d}:{s:02d} KST"
        if state["valid"]:
            state["lat"] = to_degrees(f[3], f[4])
            state["lon"] = to_degrees(f[5], f[6])
            alt = "-" if state["alt"] is None else f"{state['alt']:.1f}"
            print(f"{stamp}  위도 {state['lat']:.5f}  경도 {state['lon']:.5f}  "
                  f"위성 {state['sats']}개  고도 {alt} m")
        else:
            print(f"{stamp}  위치 확인 중 (위성 {state['sats']}개)")


# GPS 흉내: UART1이 1초마다 RMC·GGA 문장을 보낸다 (SIMULATE = True일 때만)
def nmea(body):
    c = 0
    for ch in body:
        c ^= ord(ch)
    return f"${body}*{c:02X}\r\n".encode()


def simulate(n):
    fix = n >= 3                       # 처음 3초는 위치를 못 잡은 상태
    hhmmss = f"0535{n % 60:02d}.00"
    rmc = nmea(f"GPRMC,{hhmmss},{'A' if fix else 'V'},3727.6000,N,12707.8000,E,0.0,0.0,161026,,,A")
    gga = nmea(f"GPGGA,{hhmmss},3727.6000,N,12707.8000,E,{1 if fix else 0},{8 if fix else 2:02d},1.0,45.3,M,18.5,M,,")
    if n % 7 == 6:                     # 가끔 잡음으로 글자 하나가 깨진 문장
        rmc = rmc.replace(b"3727", b"3707")
    sim.write(gga + rmc)


if SIMULATE:
    sim = UART(1, baudrate=GPS_BAUD, tx=Pin(SIM_TX), rx=Pin(SIM_RX))
sim_n = 0
sim_at = time.ticks_ms()

bad = 0
last_rx = time.ticks_ms()
link_up = True

while True:
    now = time.ticks_ms()
    if SIMULATE and time.ticks_diff(now, sim_at) >= 1000:
        sim_at = now
        simulate(sim_n)
        sim_n += 1

    line = reader.poll()
    if line:
        last_rx = now
        if not link_up:
            link_up = True
            print("GPS 데이터 수신 재개")
        if checksum_ok(line):
            handle(line.decode())
        else:
            bad += 1
            print(f"체크섬 오류: 문장 버림 (누적 {bad}개)")
    elif link_up and time.ticks_diff(now, last_rx) > NO_DATA_MS:
        link_up = False
        print("GPS 데이터 없음: 배선과 전원, 보율을 확인하세요")

    time.sleep_ms(10)
