# devtools.py — 보드의 /lib 폴더에 저장
"""장치 기능을 LLM이 쓸 수 있는 도구로 정의하고, 검사한 뒤 실행한다 (36장, 46장).

tools = Tools(confirm=함수)
@tools.tool("desk_light", "설명", {"on": {"type": "boolean", "description": "..."}}, rate=0, confirm=False)
def desk_light(on): ...

tools.schema()          : 도구 목록 [{"name", "description", "input_schema"}] (Claude API의 도구 형식)
tools.call(name, args)  : 검사 → 실행 → {"ok": True, "result": ...} 또는 {"ok": False, "error": "이유"}
tools.check = False     : 검사를 끈다 (36.5절 기본 예제에서만)

검사 (36.5절)
  도구   : 등록한 도구만 실행한다
  인자   : 정한 인자만, 빠짐없이, 형식(type)과 범위(minimum, maximum), 선택지(enum)를 지켜야 한다
  rate   : 같은 도구를 rate초 안에 다시 부르면 거절한다
  confirm: confirm=True인 도구는 confirm(name, args)가 True일 때만 실행한다 (사람의 승인)
  log    : 최근 호출 기록 (시각, 도구, 인자, 결과)
"""
import time

TYPES = {"boolean": (bool,), "integer": (int,), "number": (int, float), "string": (str,)}


class Tools:
    def __init__(self, confirm=None, log_size=20):
        self.tools = {}
        self.confirm = confirm
        self.check = True
        self.log = []
        self.log_size = log_size

    def tool(self, name, description, params=None, required=None, rate=0, confirm=False):
        params = params or {}

        def deco(fn):
            self.tools[name] = {"fn": fn, "description": description, "params": params,
                                "required": list(params) if required is None else required,
                                "rate": rate, "confirm": confirm, "last": None}
            return fn
        return deco

    def schema(self):
        return [{"name": name, "description": t["description"],
                 "input_schema": {"type": "object", "properties": t["params"], "required": t["required"]}}
                for name, t in self.tools.items()]

    def _validate(self, t, args):
        if not isinstance(args, dict):
            return "인자는 이름: 값 형태의 객체여야 한다"
        for k in args:
            if k not in t["params"]:
                return "알 수 없는 인자: " + k
        for k in t["required"]:
            if k not in args:
                return "빠진 인자: " + k
        for k, v in args.items():
            p = t["params"][k]
            ok = isinstance(v, TYPES[p["type"]])
            if isinstance(v, bool) and p["type"] != "boolean":
                ok = False                  # 파이썬에서 True는 정수 1이기도 하다
            if not ok:
                return "{}: {} 형식이어야 한다 (받은 값 {!r})".format(k, p["type"], v)
            if "enum" in p and v not in p["enum"]:
                return "{}: {} 중 하나여야 한다 (받은 값 {!r})".format(k, p["enum"], v)
            if ("minimum" in p and v < p["minimum"]) or ("maximum" in p and v > p["maximum"]):
                return "{}: {}~{} 범위여야 한다 (받은 값 {!r})".format(k, p.get("minimum"), p.get("maximum"), v)
        return None

    def _guard(self, t, name, args, now):
        """실행하면 안 되는 이유. 없으면 None."""
        err = self._validate(t, args)
        if err:
            return err
        if t["rate"] and t["last"] is not None and time.ticks_diff(now, t["last"]) < t["rate"] * 1000:
            return "너무 자주 호출했다. {}초 뒤에 다시".format(t["rate"])
        if t["confirm"] and not (self.confirm and self.confirm(name, args)):
            return "사용자가 장치에서 승인하지 않았다"
        return None

    def call(self, name, args):
        t = self.tools.get(name)
        now = time.ticks_ms()
        if t is None:
            err = "없는 도구: " + str(name)
        else:
            err = self._guard(t, name, args, now) if self.check else None
        if err:
            res = {"ok": False, "error": err}
        else:
            try:
                res = {"ok": True, "result": t["fn"](**args)}
                t["last"] = now
            except Exception as e:
                res = {"ok": False, "error": "실행 오류: " + repr(e)}
        self.log.append((now, name, args, res["ok"]))
        if len(self.log) > self.log_size:
            self.log.pop(0)
        return res
