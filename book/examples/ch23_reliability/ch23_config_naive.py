# ch23_config_naive.py — 설정 파일을 쓰는 도중 전원이 끊기면 다음 부팅에서 읽을 수 없다
import json

PATH = "/config.json"
cfg = {"interval_s": 10, "threshold": 28.5, "name": "온실-1"}

with open(PATH, "w") as f:
    f.write(json.dumps(cfg))
print("저장:", open(PATH).read())

# 전원이 끊긴 상황을 흉내 낸다: 파일을 새로 열고 절반만 쓴 채 끝남
data = json.dumps({"interval_s": 60, "threshold": 30.0, "name": "온실-1"})
f = open(PATH, "w")                         # "w"로 여는 순간 예전 내용은 지워진다
f.write(data[:len(data) // 2])
f.close()

print("다음 부팅에서 읽기:")
with open(PATH) as f:
    cfg = json.load(f)                      # ValueError: 깨진 JSON → 프로그램이 시작조차 못 함
