# ch23_config_safe.py — 임시 파일 + 이름 바꾸기로 저장하고, 깨졌으면 기본값으로 시작한다
import json
import os
from safefile import atomic_write, load_json, save_json, free_kb

PATH = "/config.json"
DEFAULT = {"interval_s": 10, "threshold": 28.5, "name": "온실-1"}

cfg = load_json(PATH, DEFAULT)              # 파일이 없거나 깨졌으면 기본값
print("시작 설정:", cfg)

cfg["interval_s"] = 60
print("바뀌어서 저장함:", save_json(PATH, cfg))
print("같은 내용이라 저장 안 함:", save_json(PATH, cfg))

# 임시 파일을 쓰다가 전원이 끊긴 상황: 원래 파일은 그대로 남는다
with open(PATH + ".tmp", "w") as f:
    f.write('{"interval_s": 9')            # 반쯤 쓰다 끊김 (이름 바꾸기 전)
print("끊긴 뒤 읽기:", load_json(PATH, DEFAULT))
os.remove(PATH + ".tmp")

print("파일 시스템 남은 공간: {}KB".format(free_kb()))
