# ch12_bcd.py — BCD와 10진수 사이의 변환
def bcd2dec(b):
    return (b >> 4) * 10 + (b & 0x0F)


def dec2bcd(d):
    return ((d // 10) << 4) | (d % 10)


for d in (0, 9, 10, 45, 59, 99):
    b = dec2bcd(d)
    print(f"{d:2d} → 0x{b:02X} = 0b{b:08b} → {bcd2dec(b)}")
