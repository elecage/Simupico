# ecgmon/packet.py — 피코와 PC가 함께 쓰는 UDP 패킷 형식
"""[머리 "ECG1" 4][번호 H][상태 B][심박 B][R파 수 B][첫 샘플 번호 I][R파 샘플 번호 I × R파 수][샘플 h × n]

상태: 1 = 전극 떨어짐. 심박: 0이면 아직 모름.
샘플은 거른 심전도(ADC 단위, 0 중심). 샘플 번호는 측정을 시작한 뒤의 순번이다.
"""
import struct

MAGIC = b"ECG1"
HEAD = "<HBBBI"                                 # 번호, 상태, 심박, R파 수, 첫 샘플 번호
HEAD_SIZE = struct.calcsize(HEAD)               # 9
LEADS_OFF = 1


def pack(seq, flags, bpm, n0, rs, samples):
    """samples: array('h'). rs: R파 샘플 번호의 목록."""
    head = struct.pack(HEAD, seq & 0xFFFF, flags, bpm, len(rs), n0)
    return (MAGIC + head + struct.pack("<{}I".format(len(rs)), *rs)
            + struct.pack("<{}h".format(len(samples)), *samples))


def unpack(data):
    if data[:4] != MAGIC:
        return None
    seq, flags, bpm, nr, n0 = struct.unpack_from(HEAD, data, 4)
    k = 4 + HEAD_SIZE
    rs = list(struct.unpack_from("<{}I".format(nr), data, k))
    k += 4 * nr
    n = (len(data) - k) // 2
    samples = struct.unpack_from("<{}h".format(n), data, k)
    return {"seq": seq, "leads_off": bool(flags & LEADS_OFF), "bpm": bpm or None,
            "n0": n0, "r": rs, "samples": samples}
