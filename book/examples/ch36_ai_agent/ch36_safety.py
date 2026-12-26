# ch36_safety.py — LLM이 보낼 수 있는 잘못된 호출을 그대로 실행해 보고, 검사를 켜서 다시 실행한다
import time
from desk_tools import tools, heater_off

CHECK = False           # 36.5 개선: True
tools.check = CHECK

CASES = [
    ("없는 도구", "door_unlock", {}),
    ("범위 밖 값", "blind_set", {"percent": 250}),
    ("문자열 숫자", "blind_set", {"percent": "50"}),
    ("모르는 인자", "desk_light", {"on": True, "brightness": 100}),
    ("너무 긴 시간", "heater_on", {"minutes": 600}),
    ("연달아 호출", "blind_set", {"percent": 10}),
    ("연달아 호출", "blind_set", {"percent": 90}),
    ("승인 없는 전열기", "heater_on", {"minutes": 5}),     # 버튼을 누르지 않고 기다린다
]

for why, name, args in CASES:
    res = tools.call(name, args)
    print("{:10s} {} {} → {}".format(why, name, args, res))
    heater_off()                            # 다음 시험을 위해 끈다
    time.sleep_ms(100)
