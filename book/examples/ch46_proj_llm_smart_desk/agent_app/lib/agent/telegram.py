# agent/telegram.py — 텔레그램 봇 API: 롱 폴링으로 메시지를 받고 답을 보낸다 (46.2절)
"""bot = Bot(token, allow=[내 chat_id], tls=ctx)
await bot.skip_backlog()                   # 꺼져 있는 동안 쌓인 메시지는 실행하지 않는다
async for chat, text in bot.messages(): ...
await bot.send(chat, "답")
"""
from agent.https import request, HTTPError

HOST = "api.telegram.org"
MAX_TEXT = 4000                             # 텔레그램 메시지 한 개의 한도(4096자)보다 조금 작게


class Bot:
    def __init__(self, token, allow, host=HOST, port=443, tls=True, poll_s=25):
        self.token = token
        self.allow = set(allow)             # 명령을 받을 chat_id (46.2절)
        self.host, self.port, self.tls = host, port, tls
        self.poll_s = poll_s                # 롱 폴링: 새 메시지가 없으면 서버가 이만큼 기다렸다가 답한다
        self.offset = 0                     # 다음에 받을 update_id. 받은 것보다 1 크게 보내면 그 전의 것은 지워진다
        self.denied = 0                     # 허용하지 않은 사람이 보낸 메시지 수

    async def call(self, method, params, timeout=15):
        status, r = await request("POST", self.host, "/bot{}/{}".format(self.token, method), params,
                                  port=self.port, tls=self.tls, timeout=timeout)
        if not r.get("ok"):
            raise HTTPError("텔레그램 {} 실패 ({}): {}".format(method, status, r.get("description")))
        return r["result"]

    async def skip_backlog(self):
        """마지막 update 하나만 받아 offset을 그 다음으로 맞춘다. 쌓인 메시지가 몇 개든 실행하지 않는다."""
        ups = await self.call("getUpdates", {"offset": -1, "timeout": 0})
        if ups:
            self.offset = ups[-1]["update_id"] + 1
        return len(ups)

    async def updates(self):
        """새 update 목록. 없으면 poll_s초 동안 기다렸다가 빈 목록."""
        ups = await self.call("getUpdates", {"offset": self.offset, "timeout": self.poll_s,
                                             "allowed_updates": ["message"]}, timeout=self.poll_s + 10)
        if ups:
            self.offset = ups[-1]["update_id"] + 1      # 다음 요청에서 이것까지 받았다고 알린다
        return ups

    def accept(self, u):
        """(chat_id, 글) 또는 None. 허용하지 않은 사람, 글이 아닌 메시지는 None."""
        m = u.get("message") or {}
        chat = m.get("chat", {}).get("id")
        text = m.get("text")
        if chat is None or text is None:
            return None
        if chat not in self.allow:
            self.denied += 1
            return None
        return chat, text

    async def send(self, chat, text):
        if len(text) > MAX_TEXT:
            text = text[:MAX_TEXT] + "…"
        return await self.call("sendMessage", {"chat_id": chat, "text": text})
