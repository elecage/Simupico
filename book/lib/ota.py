# ota.py — 보드의 /lib 폴더에 저장
"""파일 단위 무선 업데이트(OTA)와 되돌리기 (28.4절).

서버의 manifest.json  {"version": "1.1.0", "files": [{"path": "app.py", "size": 1234, "sha256": "..."}]}
서버의 manifest.sig   manifest.json 전체의 HMAC-SHA256 (16진수). 비밀 키를 아는 쪽만 만들 수 있다.

check()      : 새 버전의 매니페스트를 받아 서명을 확인한다. 새 버전이 없으면 None.
download()   : 파일마다 "이름.new"로 받으며 크기와 SHA-256을 확인한다. 하나라도 틀리면 모두 지운다.
apply()      : 기존 파일을 "이름.bak"으로 옮기고 .new를 제자리에 놓은 뒤 "시험(trial)" 상태로 재시작한다.
boot_check() : main.py 맨 앞에서 부른다. 시험 중인 버전이 MAX_TRIES번 넘게 부팅하면 .bak으로 되돌린다.
confirm()    : 새 버전이 제대로 돈다고 판단되면 응용 프로그램이 부른다. .bak을 지우고 확정한다.
"""
import binascii
import hashlib
import json
import machine
import os
import requests

ROOT = "/"                          # 업데이트하는 파일의 기준 폴더
STATE = "ota.json"                  # 현재 버전과 업데이트 상태
MAX_TRIES = 3                       # 확정 전에 허용하는 부팅 횟수
CHUNK = 1024


class OTAError(Exception):
    pass


def _exists(path):
    try:
        os.stat(path)
        return True
    except OSError:
        return False


def _remove(path):
    try:
        os.remove(path)
    except OSError:
        pass


def _load_state():
    try:
        with open(ROOT + STATE) as f:
            return json.load(f)
    except (OSError, ValueError):
        return {"version": "0.0.0", "state": "ok", "bad": []}


def _save_state(st):
    tmp = ROOT + STATE + ".tmp"
    with open(tmp, "w") as f:
        json.dump(st, f)
    os.rename(tmp, ROOT + STATE)            # 23장의 원자적 쓰기


def version():
    return _load_state()["version"]


def _hmac(key, msg):
    """HMAC-SHA256 (RFC 2104)."""
    if len(key) > 64:
        key = hashlib.sha256(key).digest()
    key = key + bytes(64 - len(key))
    inner = hashlib.sha256(bytes(b ^ 0x36 for b in key) + msg).digest()
    return hashlib.sha256(bytes(b ^ 0x5C for b in key) + inner).digest()


def _get(url):
    r = requests.get(url, timeout=10)
    if r.status_code != 200:
        r.close()
        raise OTAError("HTTP {}: {}".format(r.status_code, url))
    return r


def check(base_url, key):
    """새 버전이 있으면 매니페스트(dict), 없으면 None."""
    raw = _get(base_url + "manifest.json").content
    sig = _get(base_url + "manifest.sig").content.strip()
    if binascii.hexlify(_hmac(key.encode(), raw)) != sig:
        raise OTAError("서명이 맞지 않음")          # 위조되었거나 키가 다르다
    man = json.loads(raw)
    st = _load_state()
    if st["state"] != "ok":
        raise OTAError("앞의 업데이트를 아직 시험 중")
    if man["version"] == st["version"] or man["version"] in st.get("bad", []):
        return None
    for f in man["files"]:
        parts = f["path"].split("/")
        if any(p in ("", ".", "..") for p in parts) or f["path"] == "main.py":
            raise OTAError("허용하지 않는 경로: " + f["path"])
    return man


def _makedirs(path):
    parts = path.split("/")[:-1]
    d = ROOT.rstrip("/")
    for p in parts:
        d += "/" + p
        if not _exists(d):
            os.mkdir(d)


def _fetch(base_url, f, buf):
    path = ROOT + f["path"] + ".new"
    _makedirs(f["path"])
    h = hashlib.sha256()
    size = 0
    r = _get(base_url + f["path"])
    try:
        with open(path, "wb") as out:
            while True:
                n = r.raw.readinto(buf)
                if not n:
                    break
                chunk = memoryview(buf)[:n]
                h.update(chunk)
                out.write(chunk)
                size += n
    finally:
        r.close()
    if size != f["size"]:
        raise OTAError("크기가 다름: {} ({}/{})".format(f["path"], size, f["size"]))
    if binascii.hexlify(h.digest()).decode() != f["sha256"]:
        raise OTAError("SHA-256이 다름: " + f["path"])


def download(base_url, man, verbose=True):
    total = sum(f["size"] for f in man["files"])
    st = os.statvfs(ROOT)
    free = st[0] * st[3]
    if free < total * 2 + 16384:            # .new와 .bak이 함께 놓일 자리 + 여유
        raise OTAError("공간 부족: 필요 {}B, 남음 {}B".format(total * 2 + 16384, free))
    buf = bytearray(CHUNK)
    try:
        for f in man["files"]:
            _fetch(base_url, f, buf)
            if verbose:
                print("  받음:", f["path"], f["size"], "B")
    except Exception:
        for f in man["files"]:
            _remove(ROOT + f["path"] + ".new")   # 반쯤 받은 파일을 남기지 않는다
        raise


def _swap(paths):
    for p in paths:
        p = ROOT + p
        if _exists(p + ".new"):             # 이미 바꾼 파일은 건너뛴다 (다시 불러도 안전)
            if _exists(p):
                os.rename(p, p + ".bak")
            os.rename(p + ".new", p)


def apply(man, reset=True):
    st = _load_state()
    paths = [f["path"] for f in man["files"]]
    for p in paths:
        _remove(ROOT + p + ".bak")
    st.update({"state": "applying", "prev": st["version"], "version": man["version"], "tries": 0,
               "files": paths, "added": [p for p in paths if not _exists(ROOT + p)]})
    _save_state(st)                         # 바꾸는 도중에 전원이 끊기면 boot_check()가 마저 바꾼다
    _swap(paths)
    st["state"] = "trial"
    _save_state(st)
    if reset:
        machine.reset()


def _rollback(st):
    for p in st["files"]:
        p = ROOT + p
        if _exists(p + ".bak"):
            os.rename(p + ".bak", p)
    for p in st["added"]:
        _remove(ROOT + p)                   # 새 버전에서 처음 생긴 파일
    st.setdefault("bad", []).append(st["version"])
    st.update({"state": "ok", "version": st["prev"], "files": [], "added": []})
    _save_state(st)


def boot_check():
    """main.py 맨 앞에서 부른다. 돌려주는 값: "ok", "trial", "rolled-back"."""
    st = _load_state()
    if st["state"] == "applying":
        _swap(st["files"])
        st["state"] = "trial"
    if st["state"] != "trial":
        return "ok"
    st["tries"] += 1
    if st["tries"] > MAX_TRIES:
        bad = st["version"]
        _rollback(st)
        print("OTA: {} 버전이 {}번 실패해 {} 버전으로 되돌림".format(bad, MAX_TRIES, st["version"]))
        return "rolled-back"
    _save_state(st)
    return "trial"


def confirm():
    """새 버전을 확정한다. 시험 중이 아니면 아무 일도 하지 않는다."""
    st = _load_state()
    if st["state"] != "trial":
        return False
    files = st["files"]
    st.update({"state": "ok", "files": [], "added": []})
    _save_state(st)                         # 먼저 확정한다. 남은 .bak은 해가 없다
    for p in files:
        _remove(ROOT + p + ".bak")
    return True


def update(base_url, key, verbose=True):
    """확인 → 내려받기 → 적용(재시작). 새 버전이 없으면 False."""
    man = check(base_url, key)
    if man is None:
        if verbose:
            print("OTA: 새 버전 없음 (지금 {})".format(version()))
        return False
    if verbose:
        print("OTA: {} → {}".format(version(), man["version"]))
    download(base_url, man, verbose)
    apply(man)
    return True
