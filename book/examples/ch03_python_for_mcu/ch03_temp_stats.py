# ch03_temp_stats.py
from chipsensor import read_temp
import time

samples = []
for _ in range(10):
    samples.append(read_temp())
    time.sleep_ms(100)

print("측정값 :", [round(t, 1) for t in samples])
print(f"평균   : {sum(samples) / len(samples):.2f} °C")
print(f"최소   : {min(samples):.2f} °C")
print(f"최대   : {max(samples):.2f} °C")
