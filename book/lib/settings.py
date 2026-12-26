# settings.py — 보드의 /lib 폴더에 저장
"""설정과 비밀 정보를 코드에서 떼어 JSON 파일로 관리한다 (28.1절).

Settings     : 기본값 + 파일에 저장된 값. 이름과 형식이 맞는 값만 받아들인다.
load_secrets : 비밀 정보(Wi-Fi 비밀번호, 브로커 비밀번호, 키)를 따로 읽는다.
mask         : 비밀 값을 화면, 로그, 웹 응답에 내보낼 때 가린다.
저장은 23장의 save_json()을 쓰므로 전원이 끊겨도 파일이 깨지지 않는다.
"""
from safefile import load_json, save_json


def _check(key, value, defaults):
    """이름과 형식을 검사해 저장할 값을 돌려준다. 틀리면 ValueError."""
    if key not in defaults:
        raise ValueError("모르는 설정: " + key)
    old = defaults[key]
    if isinstance(old, float) and type(value) in (int, float):
        return float(value)                 # 30 → 30.0 (True는 int가 아니라 bool이라 걸러진다)
    if type(value) is not type(old):
        raise ValueError("형식이 틀림: " + key)
    return value


class Settings:
    def __init__(self, path, defaults):
        self.path = path
        self.defaults = defaults
        self.data = dict(defaults)
        self.ignored = []                   # 파일에 있었지만 버린 이름
        for k, v in load_json(path, {}).items():
            try:
                self.data[k] = _check(k, v, defaults)
            except ValueError:
                self.ignored.append(k)

    def __getitem__(self, key):
        return self.data[key]

    def update(self, changes):
        """바꿀 값을 모두 검사한 뒤 한꺼번에 저장한다. 바뀐 이름 목록을 돌려준다."""
        changes = {k: _check(k, v, self.defaults) for k, v in changes.items()}
        changed = [k for k, v in changes.items() if self.data[k] != v]
        self.data.update(changes)
        self._save()
        return changed

    def reset(self):
        self.data = dict(self.defaults)
        self._save()

    def _save(self):
        # 기본값과 다른 것만 저장한다: 새 버전에서 기본값을 바꾸면 그대로 따라간다
        save_json(self.path, {k: v for k, v in self.data.items() if v != self.defaults[k]})


def load_secrets(path="/secrets.json", required=("ssid", "password")):
    s = load_json(path, None)
    if s is None:
        raise OSError("비밀 정보 파일이 없음: " + path)
    missing = [k for k in required if not s.get(k)]
    if missing:
        raise ValueError("비밀 정보가 빠짐: " + ", ".join(missing))
    return s


def mask(value):
    """'my-password' → 'my*********'"""
    value = str(value)
    return value[:2] + "*" * (len(value) - 2) if len(value) > 2 else "***"
