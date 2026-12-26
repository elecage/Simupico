# ch02_fs_info.py
# 2.5 보드 파일 시스템의 파일 목록과 남은 공간 확인
import os

st = os.statvfs("/")
block = st[0]                 # 블록 크기 (바이트)
total = st[2] * block         # 전체 블록 수 × 블록 크기
free = st[3] * block          # 남은 블록 수 × 블록 크기

print("파일 목록 :", os.listdir("/"))
print("전체 공간 : %d KB" % (total // 1024))
print("남은 공간 : %d KB" % (free // 1024))
