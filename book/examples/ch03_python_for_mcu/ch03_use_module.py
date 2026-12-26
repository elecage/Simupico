# ch03_use_module.py
from chipsensor import read_temp

print(f"온도: {read_temp():.1f} °C")
