# ch03_break.py — 최대 10초 동안 버튼을 기다린다
import rp2
import time

for sec in range(10):
    if rp2.bootsel_button():
        print("버튼 눌림")
        break
    print(f"{10 - sec}초 남음")
    time.sleep(1)
else:
    print("시간 초과")
