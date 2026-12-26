# ch03_wait_button.py
import rp2
import time

print("BOOTSEL 버튼을 눌러 주세요")
while not rp2.bootsel_button():
    time.sleep_ms(10)
print("눌렸습니다!")
