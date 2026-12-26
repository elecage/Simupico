# agent/rules.py — LLM이 만든 규칙을 장치가 스스로 실행한다 (46.5절)
"""규칙: "온도가 28도를 넘으면 블라인드를 닫는다"
  {"id": 1, "sensor": "temperature_c", "op": ">", "value": 28.0, "action": "blind_close", "hyst": 1.0}

rules = Rules(tools, path="/rules.json")
rules.register(tools)        # rule_add, rule_list, rule_remove 도구를 LLM에 준다
events = rules.evaluate(status)   # 장치가 30초마다 부른다. LLM도 인터넷도 쓰지 않는다

안전 (46.6절)
  - 규칙이 할 수 있는 일은 ACTIONS 목록뿐이다. 전열기 켜기처럼 사람의 승인이 필요한 일은 없다
  - 규칙은 MAX_RULES개까지
  - 조건이 거짓에서 참으로 바뀔 때 한 번만 실행하고, hyst만큼 되돌아가야 다시 실행할 수 있다
"""
import safefile                             # 23장

MAX_RULES = 8
SENSORS = ("temperature_c", "hour")         # 칩 온도(실내 온도 대신), 한국 시각의 시
ACTIONS = {                                 # 규칙의 동작 이름 → (도구, 인자)
    "light_on": ("desk_light", {"on": True}),
    "light_off": ("desk_light", {"on": False}),
    "blind_open": ("blind_set", {"percent": 100}),
    "blind_half": ("blind_set", {"percent": 50}),
    "blind_close": ("blind_set", {"percent": 0}),
    "heater_off": ("heater_off", {}),
}


class Rules:
    def __init__(self, tools, path="/rules.json", hysteresis=True):
        self.tools = tools
        self.path = path
        self.hysteresis = hysteresis        # False: 조건이 참인 동안 평가할 때마다 실행 (기본 예제)
        self.rules = safefile.load_json(path, [])
        for r in self.rules:
            r["armed"] = True               # 다시 켜면 조건을 처음부터 본다

    def _save(self):
        safefile.save_json(self.path, [{k: v for k, v in r.items() if k != "armed"} for r in self.rules])

    def add(self, sensor, op, value, action, hyst=1.0):
        if len(self.rules) >= MAX_RULES:
            return {"error": "규칙은 {}개까지다. 먼저 지워라".format(MAX_RULES)}
        rid = max([r["id"] for r in self.rules] + [0]) + 1
        r = {"id": rid, "sensor": sensor, "op": op, "value": float(value), "action": action,
             "hyst": float(hyst), "armed": True}
        self.rules.append(r)
        self._save()
        return {"rule": self.text(r)}

    def remove(self, rid):
        n = len(self.rules)
        self.rules = [r for r in self.rules if r["id"] != rid]
        self._save()
        return {"removed": n != len(self.rules)}

    @staticmethod
    def text(r):
        return "#{} {} {} {:g} → {}".format(r["id"], r["sensor"], r["op"], r["value"], r["action"])

    def register(self, tools):
        """규칙을 다루는 도구 세 개를 Tools에 더한다. 인자는 devtools가 검사한다 (36.5절)."""
        tools.tool("rule_add", "조건이 맞으면 장치가 스스로 동작하는 규칙을 만든다. 예: 온도가 28도를 넘으면 블라인드를 닫는다. "
                   "규칙은 LLM 없이 장치가 30초마다 확인한다. 전열기를 켜는 규칙은 만들 수 없다.",
                   {"sensor": {"type": "string", "enum": list(SENSORS),
                               "description": "temperature_c: 실내 온도(°C), hour: 한국 시각의 시(0~23)"},
                    "op": {"type": "string", "enum": [">", "<"], "description": "> 넘으면, < 아래로 내려가면"},
                    "value": {"type": "number", "minimum": -10, "maximum": 50, "description": "기준값"},
                    "action": {"type": "string", "enum": list(ACTIONS), "description": "할 일"}}, rate=30)(self.add)
        tools.tool("rule_list", "지금 저장된 규칙 목록을 읽는다.")(lambda: {"rules": [self.text(r) for r in self.rules]})
        tools.tool("rule_remove", "번호로 규칙 하나를 지운다.",
                   {"id": {"type": "integer", "minimum": 1, "maximum": 999, "description": "규칙 번호"}})(
                       lambda id: self.remove(id))

    def evaluate(self, status):
        """status: 센서 값 dict. 실행한 규칙마다 (규칙 글, 결과)를 돌려준다."""
        events = []
        for r in self.rules:
            v = status.get(r["sensor"])
            if v is None:
                continue
            gt = r["op"] == ">"
            hit = v > r["value"] if gt else v < r["value"]
            if self.hysteresis:
                back = r["value"] - r["hyst"] if gt else r["value"] + r["hyst"]
                if not r["armed"]:
                    if (v < back) if gt else (v > back):
                        r["armed"] = True   # 충분히 되돌아갔다: 다음에 다시 넘으면 실행
                    continue
                if hit:
                    r["armed"] = False
            if hit:
                tool, args = ACTIONS[r["action"]]
                events.append((self.text(r), self.tools.call(tool, args)))
        return events
