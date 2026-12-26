# ch18_counts_per_rev.py — 출력축을 손으로 10바퀴 돌려 1회전당 카운트를 잰다
from encoder import Encoder

ENC_A, ENC_B = 18, 19
TURNS = 10

enc = Encoder(ENC_A, ENC_B, mode=4)
input("바퀴(출력축)에 표시를 하고 Enter를 누르세요: ")
enc.reset()
input(f"같은 방향으로 정확히 {TURNS}바퀴 돌린 뒤 Enter를 누르세요: ")
c = abs(enc.read())
print(f"4체배 카운트 {c} → 1회전당 {c / TURNS:.1f}")
print(f"2체배라면 {c / TURNS / 2:.1f}, 1체배라면 {c / TURNS / 4:.1f}")
print("놓친 에지:", enc.errors)
