# scope/decode.py — 로직 분석기 샘플에서 UART와 I2C를 읽어 낸다 (45.5절)
"""buf: 샘플마다 1바이트, 비트 k = 채널 k. 하드웨어를 쓰지 않으므로 PC에서 시험한다.

uart(buf, ch, rate, baud)   → [(샘플 번호, 바이트 또는 None(틀) )]
auto_baud(buf, ch, rate)    → 가장 가까운 표준 보율 또는 None
i2c(buf, sda, scl)          → [(샘플 번호, "S" | "P" | "A" | "N" | "W 0x38" | "R 0x38" | "0xAC")]
"""
BAUDS = (1200, 2400, 4800, 9600, 19200, 38400, 57600, 115200, 230400, 460800, 921600)


def uart(buf, ch, rate, baud, limit=64):
    """8N1, 쉴 때 1. 시작 비트의 하강 에지에서 비트 시간의 1.5, 2.5, …배 지점을 읽는다."""
    bit = 1 << ch
    spb = rate / baud               # 비트 하나의 샘플 수
    end = len(buf) - int(spb * 10)
    out = []
    i = 0
    while i < end and len(out) < limit:
        if buf[i] & bit or (i > 0 and not buf[i - 1] & bit):   # 0번 샘플은 트리거 직후일 수 있다
            i += 1
            continue
        if buf[int(i + spb / 2)] & bit:      # 시작 비트 가운데가 1이면 잡음
            i += 1
            continue
        v = 0
        for k in range(8):                   # LSB 먼저
            if buf[int(i + spb * (1.5 + k))] & bit:
                v |= 1 << k
        stop = buf[int(i + spb * 9.5)] & bit
        out.append((i, v if stop else None))  # 정지 비트가 0이면 틀 오류
        i = int(i + spb * 9.5)
    return out


def runs(buf, ch, limit=200):
    """같은 레벨이 이어진 길이(샘플 수). 처음과 끝의 잘린 구간은 뺀다."""
    bit = 1 << ch
    out = []
    last = buf[0] & bit
    n = 0
    first = True
    for v in buf:
        b = v & bit
        if b == last:
            n += 1
            continue
        if not first:
            out.append(n)
            if len(out) >= limit:
                break
        first = False
        last, n = b, 1
    return out


def auto_baud(buf, ch, rate, tol=0.12):
    """가장 짧은 구간 = 비트 하나라고 보고, 가까운 표준 보율을 고른다."""
    r = [x for x in runs(buf, ch) if x >= 2]  # 1샘플짜리는 잡음이나 경계로 본다
    if not r:
        return None
    est = rate / min(r)
    best = min(BAUDS, key=lambda b: abs(b - est))
    return best if abs(best - est) <= tol * best else None


def i2c(buf, sda, scl, limit=64):
    d, c = 1 << sda, 1 << scl
    out = []
    psda, pscl = buf[0] & d, buf[0] & c
    bits, nbit, first = 0, -1, False             # 시작 조건 전에는 비트를 세지 않는다
    if pscl and not psda:                       # SDA 하강에서 트리거했다면 0번 샘플이 시작 조건 직후
        out.append((0, "S"))
        nbit, first = 0, True
    for i in range(1, len(buf)):
        v = buf[i]
        s, k = v & d, v & c
        if k and pscl:                          # SCL이 1인 동안 SDA가 바뀌면 시작이나 정지
            if psda and not s:
                out.append((i, "S"))
                bits, nbit, first = 0, 0, True
            elif not psda and s:
                out.append((i, "P"))
                nbit = -1                       # 다음 시작까지 비트를 세지 않는다
        elif k and not pscl and nbit >= 0:     # SCL 상승 에지에서 SDA를 읽는다
            if nbit < 8:
                bits = (bits << 1) | (1 if s else 0)
                nbit += 1
            else:                               # 9번째 비트 = ACK(0) / NACK(1)
                if first:
                    out.append((i, "{} 0x{:02X}".format("R" if bits & 1 else "W", bits >> 1)))
                    first = False
                else:
                    out.append((i, "0x{:02X}".format(bits)))
                out.append((i, "N" if s else "A"))
                bits, nbit = 0, 0
        psda, pscl = s, k
        if len(out) >= limit:
            break
    return out


def text(events, fmt=None):
    return " ".join((fmt(e) if fmt else str(e[1])) for e in events)
