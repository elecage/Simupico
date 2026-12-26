# ch46_llm.py — 피코가 직접 Claude API를 불러 책상 장치의 도구를 쓴다 (텔레그램 없이 Thonny 셸에서)
# /secrets.json: ssid, password, anthropic_key.  /certs에 루트 인증서(.der) (46.6절)
import asyncio
import gc
import json
import time
import wifi
from settings import Settings, load_secrets
import desk_tools                               # 36장
from agent.https import tls_from_dir
from agent.llm import Claude
from agent.config import DEFAULTS, SYSTEM

QUESTIONS = ["조명 켜 줘", "지금 온도 몇 도야?", "전열기 10분 켜 줘"]

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets(required=("ssid", "password", "anthropic_key"))
wifi.connect(sec["ssid"], sec["password"])
llm = Claude(sec["anthropic_key"], cfg["model"], cfg["max_tokens"], cfg["llm_host"], cfg["port"],
             tls_from_dir(cfg["tls_verify"]))
tools = desk_tools.tools
schema = tools.schema()
print("도구 {}개, 도구 목록 JSON {}바이트".format(len(schema), len(json.dumps(schema).encode())))


async def ask(q):
    msgs = [llm.user(q)]
    total = 0
    for step in range(4):
        gc.collect()
        free = gc.mem_free()
        t0 = time.ticks_ms()
        r = await llm.chat(SYSTEM, msgs, schema)
        total += r["tokens"]
        print("  요청 {}: {}ms, {}토큰, 메모리 여유 {}KB → {}KB".format(
            step + 1, time.ticks_diff(time.ticks_ms(), t0), r["tokens"], free // 1024, gc.mem_free() // 1024))
        msgs.append(r["raw"])
        if not r["calls"]:
            print("  답:", r["text"])
            break
        items = []
        for cid, name, args in r["calls"]:
            res = tools.call(name, args)
            print("  [도구] {} {} → {}".format(name, args, res))
            items.append((cid, name, json.dumps(res), not res["ok"]))
        msgs.append(llm.results(items))
    print("  합계 {}토큰".format(total))


async def main():
    for q in QUESTIONS:
        print("질문:", q)
        await ask(q)

asyncio.run(main())
