# ch46_resources.py — 피코 에이전트가 쓰는 메모리를 단계마다 잰다 (46.1절)
# /secrets.json: ssid, password, bot_token.  /certs에 루트 인증서
import asyncio
import gc
import time
import wifi
from settings import Settings, load_secrets
from agent.config import DEFAULTS
from agent.https import tls_from_dir, request

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets(required=("ssid", "password", "bot_token"))


def mem(step, t0=None):
    gc.collect()
    print("{:28s} 여유 {:4d}KB  사용 {:4d}KB{}".format(step, gc.mem_free() // 1024, gc.mem_alloc() // 1024,
          "" if t0 is None else "  {}ms".format(time.ticks_diff(time.ticks_ms(), t0))))


mem("시작")
wifi.connect(sec["ssid"], sec["password"])
mem("Wi-Fi 연결")
import desk_tools                               # noqa: E402  (36장)
from agent import telegram, llm, agent, rules   # noqa: E402,F401
mem("모듈 불러오기")
tls = tls_from_dir(cfg["tls_verify"])
mem("루트 인증서 읽기")


async def connect():
    """연결하고 요청 하나를 보내 답의 첫 줄을 읽는다. TLS 핸드셰이크는 처음 읽고 쓸 때 일어난다."""
    r, w = await asyncio.open_connection(cfg["tg_host"], cfg["port"], ssl=tls)
    w.write("HEAD / HTTP/1.1\r\nHost: {}\r\n\r\n".format(cfg["tg_host"]).encode())
    await w.drain()
    await r.readline()
    return r, w


async def main():
    t0 = time.ticks_ms()
    r, w = await connect()
    mem("TLS 연결 하나 (열린 채)", t0)
    t0 = time.ticks_ms()
    r2, w2 = await connect()
    mem("TLS 연결 둘 (열린 채)", t0)
    for x in (w, w2):
        x.close()
        await x.wait_closed()
    mem("연결 닫음")
    t0 = time.ticks_ms()
    st, me = await request("POST", cfg["tg_host"], "/bot{}/getMe".format(sec["bot_token"]), {},
                           port=cfg["port"], tls=tls)
    mem("getMe 요청 하나", t0)
    print("봇 이름:", me.get("result", {}).get("username"))

asyncio.run(main())
