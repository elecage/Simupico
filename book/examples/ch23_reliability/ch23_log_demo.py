# ch23_log_demo.py — RAM에 모았다가 한꺼번에 쓰는 로그, 크기 제한과 예외 기록
from logger import Logger, DEBUG
import time

log = Logger("/log.txt", level=DEBUG, max_bytes=4096, buffer_lines=20)

t0 = time.ticks_ms()
for i in range(100):
    log.debug("측정값 {}".format(i))       # 20줄마다 한 번 파일에 쓴다
log.flush()
print("100줄: {}ms".format(time.ticks_diff(time.ticks_ms(), t0)))

log.warning("배터리 전압 낮음 3.31V")       # 경고는 바로 파일에 쓴다
try:
    1 / 0
except Exception as e:
    log.exception(e, "계산 오류")           # 추적 정보까지 남긴다

print("--- 최근 기록 6줄 ---")
for line in log.tail(6):
    print(line)
