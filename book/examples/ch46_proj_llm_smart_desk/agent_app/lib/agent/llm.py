# agent/llm.py — LLM 함수 호출: Claude API와 Ollama를 같은 모양으로 다룬다 (46.3절)
"""r = await llm.chat(system, messages, tools)
   r["text"]   : 모델의 글
   r["calls"]  : [(호출 id, 도구 이름, 인자)]
   r["tokens"] : 이번 요청에 쓴 토큰 (입력 + 출력)
   r["raw"]    : 대화 기록에 그대로 붙일 모델의 답 (assistant 메시지)
llm.results(...)  : 도구 결과를 대화 기록에 붙일 메시지로 만든다
"""
from agent.https import request, HTTPError


class Claude:
    def __init__(self, key, model="claude-haiku-5-5", max_tokens=400, host="api.anthropic.com",
                 port=443, tls=True, timeout=60):
        self.key, self.model, self.max_tokens = key, model, max_tokens
        self.host, self.port, self.tls, self.timeout = host, port, tls, timeout

    async def chat(self, system, messages, tools):
        body = {"model": self.model, "max_tokens": self.max_tokens, "system": system,
                "tools": tools, "messages": messages}
        status, r = await request("POST", self.host, "/v1/messages", body,
                                  {"x-api-key": self.key, "anthropic-version": "2023-06-01"},
                                  self.port, self.tls, self.timeout)
        if status != 200:
            raise HTTPError("LLM 오류 {}: {}".format(status, r.get("error", {}).get("message", r)))
        text, calls = "", []
        for b in r["content"]:
            if b["type"] == "text":
                text += b["text"]
            elif b["type"] == "tool_use":
                calls.append((b["id"], b["name"], b["input"]))
        if calls and r.get("stop_reason") == "max_tokens":
            raise HTTPError("max_tokens에서 잘린 도구 호출")     # 인자가 덜 만들어졌을 수 있다
        u = r.get("usage", {})
        return {"text": text, "calls": calls, "raw": {"role": "assistant", "content": r["content"]},
                "tokens": u.get("input_tokens", 0) + u.get("output_tokens", 0)}

    def user(self, text):
        return {"role": "user", "content": text}

    def results(self, items):
        """items: [(호출 id, 도구 이름, 결과 문자열, 오류인지)]"""
        return {"role": "user", "content": [{"type": "tool_result", "tool_use_id": i, "content": s, "is_error": e}
                                            for i, _, s, e in items]}


class Ollama:
    """같은 네트워크의 PC에서 돌리는 Ollama (36.3절). 평문 HTTP."""

    def __init__(self, host, model="gemma4:e4b", max_tokens=400, port=11434, timeout=120):
        self.host, self.model, self.max_tokens = host, model, max_tokens
        self.port, self.timeout = port, timeout

    async def chat(self, system, messages, tools):
        fn = [{"type": "function", "function": {"name": t["name"], "description": t["description"],
                                                "parameters": t["input_schema"]}} for t in tools]
        body = {"model": self.model, "messages": [{"role": "system", "content": system}] + messages,
                "tools": fn, "stream": False, "think": False,
                "options": {"num_predict": self.max_tokens}}
        status, r = await request("POST", self.host, "/api/chat", body, None, self.port, None, self.timeout)
        if status != 200:
            raise HTTPError("LLM 오류 {}: {}".format(status, r.get("error", r)))
        m = r["message"]
        calls = [(c["function"]["name"], c["function"]["name"], c["function"]["arguments"])
                 for c in m.get("tool_calls") or []]
        return {"text": m.get("content") or "", "calls": calls, "raw": m,
                "tokens": r.get("prompt_eval_count", 0) + r.get("eval_count", 0)}

    def user(self, text):
        return {"role": "user", "content": text}

    def results(self, items):
        """Ollama는 도구 결과를 하나씩 role "tool" 메시지로 받는다. 여러 개면 목록을 돌려준다."""
        return [{"role": "tool", "content": s, "tool_name": n} for _, n, s, _ in items]
