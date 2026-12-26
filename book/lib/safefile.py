# safefile.py — 보드의 /lib 폴더에 저장
"""전원이 끊겨도 깨지지 않게 설정 파일을 쓰고 읽는다 (23.4절).

atomic_write: 임시 파일에 다 쓴 뒤 이름을 바꾼다. 이름 바꾸기는 LittleFS에서 한 번에 일어나므로
              전원이 끊겨도 "예전 파일" 아니면 "새 파일" 중 하나만 남는다.
load_json   : 파일이 없거나 깨졌으면 기본값을 돌려준다.
save_json   : 내용이 바뀌었을 때만 쓴다 (플래시 쓰기 횟수를 줄인다).
"""
import json
import os


def atomic_write(path, data):
    tmp = path + ".tmp"
    with open(tmp, "w") as f:
        f.write(data)                       # 파일을 닫아야 플래시에 확정된다
    os.rename(tmp, path)                    # 같은 이름이 있으면 바꿔치기한다


def load_json(path, default):
    try:
        with open(path) as f:
            return json.load(f)
    except (OSError, ValueError):           # 파일 없음, 내용이 깨짐
        return default


def save_json(path, obj):
    """바뀌었으면 쓰고 True, 같으면 쓰지 않고 False."""
    data = json.dumps(obj)
    try:
        with open(path) as f:
            if f.read() == data:
                return False
    except OSError:
        pass
    atomic_write(path, data)
    return True


def free_kb(path="/"):
    st = os.statvfs(path)
    return st[0] * st[3] // 1024            # 블록 크기 × 남은 블록 수
