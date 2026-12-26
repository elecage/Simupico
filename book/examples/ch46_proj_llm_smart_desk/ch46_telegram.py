# ch46_telegram.py — 텔레그램 메아리 봇: 받은 글과 보낸 사람의 chat_id를 되돌려 보낸다. 버튼도 함께 살핀다
# ASYNC = False: requests로 롱 폴링 (기본 예제)
# ASYNC = True : asyncio로 롱 폴링, 꺼져 있던 동안의 메시지 건너뛰기, 허용한 chat_id만 (46.2 개선)
# /secrets.json: ssid, password, bot_token, chat_ids(처음에는 빈 목록 []으로 두고, 답에 나온 chat_id를 적는다)
from machine import Pin
import time
import wifi                                     # 24장
from settings import Settings, load_secrets     # 28장
from agent.config import DEFAULTS

ASYNC = False

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets(required=("ssid", "password", "bot_token"))
btn = Pin(17, Pin.IN, Pin.PULL_UP)
wifi.connect(sec["ssid"], sec["password"])

if not ASYNC:
    import requests                             # 25장
    URL = "https://{}:{}/bot{}/".format(cfg["tg_host"], cfg["port"], sec["bot_token"])
    offset = 0
    while True:
        if btn.value() == 0:
            print("버튼 눌림")                  # 폴링과 폴링 사이에만 살핀다
        t0 = time.ticks_ms()
        r = requests.post(URL + "getUpdates", json={"offset": offset, "timeout": 25})
        ups = r.json()["result"]
        r.close()
        print("getUpdates {}개, {}ms".format(len(ups), time.ticks_diff(time.ticks_ms(), t0)))
        for u in ups:
            offset = u["update_id"] + 1
            m = u.get("message", {})
            chat, text = m.get("chat", {}).get("id"), m.get("text")
            if chat is not None and text is not None:
                requests.post(URL + "sendMessage", json={"chat_id": chat,
                              "text": "받음: {} (chat_id {})".format(text, chat)}).close()
else:
    import asyncio
    from agent.https import tls_from_dir
    from agent.telegram import Bot

    bot = Bot(sec["bot_token"], sec.get("chat_ids", []), cfg["tg_host"], cfg["port"],
              tls_from_dir(cfg["tls_verify"]), cfg["poll_s"])

    async def button_task():
        was = 1
        while True:
            v = btn.value()
            if v == 0 and was == 1:
                print("버튼 눌림")
            was = v
            await asyncio.sleep_ms(20)          # 롱 폴링으로 기다리는 동안에도 20ms마다

    async def main():
        asyncio.create_task(button_task())
        print("건너뛴 지난 메시지:", await bot.skip_backlog())
        while True:
            t0 = time.ticks_ms()
            ups = await bot.updates()
            print("getUpdates {}개, {}ms".format(len(ups), time.ticks_diff(time.ticks_ms(), t0)))
            for u in ups:
                m = bot.accept(u)
                if m:
                    await bot.send(m[0], "받음: {} (chat_id {})".format(m[1], m[0]))
                else:
                    print("허용하지 않은 메시지:", u.get("message", {}).get("chat", {}).get("id"))

    asyncio.run(main())
