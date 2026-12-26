# agent/agent.py — 에이전트 반복과 대화 기억 (46.4절)
"""ag = Agent(llm, tools, system, memory="short")
reply = await ag.ask("블라인드 반만 열어 줘", notify)     # notify(글): 기다리는 동안 사용자에게 알린다

memory
  "none"  : 질문마다 새 대화 (기본 예제)
  "full"  : 도구 호출까지 모두 기억 (문제 발견: 계속 커진다)
  "short" : 사용자의 말과 최종 답만, 최근 keep_turns번, keep_chars자까지 (개선 예제)
"""
import json


class Agent:
    def __init__(self, llm, tools, system, memory="short", max_steps=4, keep_turns=6, keep_chars=3000,
                 result_chars=300):
        self.llm = llm
        self.tools = tools
        self.system = system
        self.memory = memory
        self.max_steps = max_steps          # 질문 하나에 LLM을 부르는 최대 횟수
        self.keep_turns = keep_turns
        self.keep_chars = keep_chars
        self.result_chars = result_chars    # 도구 결과 하나를 LLM에 보낼 때의 최대 글자 수
        self.history = []
        self.tokens = 0                     # 지금까지 쓴 토큰 (46.6절의 하루 한도)
        self.last_tokens = 0                # 마지막 질문에 쓴 토큰

    def reset(self):
        self.history = []

    def _trim(self):
        """오래된 주고받기부터 버린다. 대화는 늘 사용자의 말로 시작해야 하므로 두 개씩 버린다."""
        h = self.history
        while len(h) > 2 * self.keep_turns or (len(h) > 2 and sum(len(json.dumps(m)) for m in h) > self.keep_chars):
            del h[:2]

    async def ask(self, text, notify=None):
        msgs = list(self.history) if self.memory != "none" else []
        msgs.append(self.llm.user(text))
        start = len(msgs) - 1
        self.last_tokens = 0                # 도중에 오류가 나도 그때까지 쓴 만큼 남는다
        reply = None
        for step in range(self.max_steps):
            r = await self.llm.chat(self.system, msgs, self.tools.schema())
            self.last_tokens += r["tokens"]
            self.tokens += r["tokens"]
            if not r["calls"]:
                reply = r["text"].strip() or "(답 없음)"
                msgs.append(r["raw"])
                break
            msgs.append(r["raw"])
            items = []
            for cid, name, args in r["calls"]:
                t = self.tools.tools.get(name)
                if notify and t and t["confirm"]:
                    await notify("{} {}: 책상의 버튼을 10초 안에 눌러 승인하세요".format(name, args))
                res = self.tools.call(name, args)
                s = json.dumps(res)
                items.append((cid, name, s[:self.result_chars], not res["ok"]))
            m = self.llm.results(items)
            msgs.extend(m if isinstance(m, list) else [m])
        if reply is None:
            reply = "도구를 {}번 써도 끝나지 않아 멈췄다".format(self.max_steps)
        if self.memory == "full":
            self.history = msgs
        elif self.memory == "short":
            self.history += [msgs[start], {"role": "assistant", "content": reply}]
            self._trim()
        return reply
