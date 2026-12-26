# app.py — 채팅으로 제어하는 피코 에이전트: 텔레그램으로 받고, LLM이 도구를 고르고, 규칙은 장치가 스스로 실행한다
from machine import WDT
import asyncio
import gc
import time
import bootstate                                # 22장
import clock                                    # 24장
import wifi                                     # 24장
from logger import Logger                       # 23장
from settings import Settings, load_secrets     # 28장
from health import Health                       # 40장
import desk_tools                               # 36장: 책상 장치 도구
from agent.config import DEFAULTS, SYSTEM
from agent.https import tls_from_dir
from agent.telegram import Bot
from agent.llm import Claude, Ollama
from agent.agent import Agent
from agent.rules import Rules
from agent.guard import Guard

WDT_MS = 15000                                  # 승인 버튼을 기다리는 10초보다 길게 (RP2350 최대 16777ms)
HELP = ("책상 장치에 말로 시키세요. 예: 조명 켜 줘, 블라인드 반만 열어, 28도 넘으면 블라인드 닫아.\n"
        "/status 상태  /rules 규칙  /reset 대화 기억 지우기  /stop 전열기 끄고 규칙 멈춤  /resume 규칙 다시")

log = Logger("/log.txt")
cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets(required=("ssid", "password", "bot_token", "chat_ids"))
health = Health()
tools = desk_tools.tools
rules = Rules(tools, hysteresis=cfg["rule_hyst"])
rules.register(tools)
guard = Guard(cfg["daily_tokens"], cfg["min_gap_s"])
inbox = []                                      # 받은 (chat, 글). 작업 태스크가 하나씩 처리한다
arrived = asyncio.Event()
st = {"paused": False}


def make_tls():
    if not cfg["tls_verify"]:
        log.warning("서버 인증서를 확인하지 않는다 (tls_verify false)")
    return tls_from_dir(cfg["tls_verify"])


def make_llm(tls):
    if cfg["llm"] == "ollama":
        return Ollama(cfg["ollama_host"], cfg["model"], cfg["max_tokens"])
    return Claude(sec["anthropic_key"], cfg["model"], cfg["max_tokens"], cfg["llm_host"], cfg["port"], tls)


tls = make_tls()
bot = Bot(sec["bot_token"], sec["chat_ids"], cfg["tg_host"], cfg["port"], tls, cfg["poll_s"])
agent = Agent(make_llm(tls), tools, SYSTEM, cfg["memory"], cfg["max_steps"], cfg["keep_turns"], cfg["keep_chars"])
keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname="pico-agent")


async def say(chat, text):
    try:
        await bot.send(chat, text)
    except Exception as e:                      # 보내기에 실패해도 장치는 계속 돈다
        log.warning("보내기 실패: {}".format(repr(e)))


async def owners(text):
    for chat in sec["chat_ids"]:
        await say(chat, text)


def status():
    s = desk_tools.read_status()
    if clock.is_set():
        s["hour"] = clock.kst()[3]
    return s


async def command(chat, text):
    """LLM 없이 처리하는 명령. 인터넷의 LLM이 멈추거나 사용량을 다 써도 쓸 수 있다."""
    cmd = text.split()[0].lower()
    if cmd in ("/start", "/help"):
        return HELP
    if cmd == "/status":
        s = status()
        return "온도 {}도, 조명 {}, 블라인드 {}%, 전열기 {}\n규칙 {}개{}, 오늘 토큰 {}/{}, 메모리 여유 {}KB".format(
            s["temperature_c"], s["light"], s["blind_percent"], s["heater"], len(rules.rules),
            " (멈춤)" if st["paused"] else "", guard.used, guard.daily_tokens, gc.mem_free() // 1024)
    if cmd == "/rules":
        return "\n".join(rules.text(r) for r in rules.rules) or "규칙 없음"
    if cmd == "/reset":
        agent.reset()
        return "대화 기억을 지웠다"
    if cmd == "/stop":
        desk_tools.heater_off()
        st["paused"] = True
        log.warning("/stop: 전열기 끔, 규칙 멈춤")
        return "전열기를 끄고 규칙을 멈췄다. /resume으로 규칙을 다시 켠다"
    if cmd == "/resume":
        st["paused"] = False
        return "규칙을 다시 켰다"
    return "모르는 명령이다. /help"


async def handle(chat, text):
    if text.startswith("/"):
        await say(chat, await command(chat, text))
        return
    why = guard.check(chat)
    if why:
        await say(chat, why)
        return
    try:
        reply = await agent.ask(text, lambda m: say(chat, m))
    except Exception as e:                      # LLM 서버 오류, 시간 초과, 메모리 부족
        log.warning("에이전트 오류: {}".format(repr(e)))
        reply = "LLM에 묻지 못했다 ({}). /status, /stop은 쓸 수 있다".format(type(e).__name__)
    guard.spend(agent.last_tokens)
    log.info("[{}] {} → {} ({}토큰)".format(chat, text, reply, agent.last_tokens))
    await say(chat, reply)
    gc.collect()


async def telegram_task():
    health.register("telegram", (cfg["poll_s"] + 40) * 1000)
    wait = 1
    first = True
    while True:
        if not keeper.connected:
            await asyncio.sleep(1)
            health.beat("telegram")
            continue
        try:
            if first:
                clock.sync_ntp(tries=1)         # 규칙의 시각, 하루 토큰 한도의 날짜 (24장). 블로킹: DNS + 최대 약 6초
                await bot.skip_backlog()        # 꺼져 있는 동안 온 메시지는 실행하지 않는다
                log.info("텔레그램 연결. 지난 메시지를 건너뜀 (다음 update {})".format(bot.offset))
                await owners("피코 에이전트가 켜졌다. 꺼져 있는 동안 보낸 메시지는 실행하지 않았다. /help")
                first = False
            for u in await bot.updates():
                m = bot.accept(u)
                if m:
                    inbox.append(m)
                    arrived.set()
                else:
                    log.warning("받지 않은 update {}".format(u.get("update_id")))
            wait = 1
        except Exception as e:
            log.warning("텔레그램 오류: {} → {}초 뒤".format(repr(e), wait))
            health.beat("telegram")             # 요청 시간(최대 poll_s + 10초) + 기다림이 건강 확인 시간을 넘지 않게
            await asyncio.sleep(wait)
            wait = min(wait * 2, 20)
        health.beat("telegram")


async def worker_task():
    while True:
        await arrived.wait()
        arrived.clear()
        while inbox:
            chat, text = inbox.pop(0)
            await handle(chat, text)


async def rule_task():
    health.register("rules", (cfg["rule_s"] + 20) * 1000)
    while True:
        await asyncio.sleep(cfg["rule_s"])
        if not st["paused"]:
            for text, res in rules.evaluate(status()):
                log.info("규칙 {} → {}".format(text, res))
                asyncio.create_task(owners("규칙 {} → {}".format(text, "완료" if res["ok"] else res["error"])))
        health.beat("rules")


async def flush_task():
    while True:
        await asyncio.sleep(60)
        log.flush()


def run():
    log.info("시작 (부팅 이유 {}, 메모리 여유 {}KB, 규칙 {}개)".format(bootstate.reason, gc.mem_free() // 1024,
                                                               len(rules.rules)))

    async def main():
        asyncio.create_task(keeper.run())
        asyncio.create_task(telegram_task())
        asyncio.create_task(worker_task())
        asyncio.create_task(rule_task())
        asyncio.create_task(flush_task())
        await health.supervise(WDT(timeout=WDT_MS), log)

    try:
        asyncio.run(main())
    except Exception as e:                      # 예상하지 못한 오류: 남기고 재시작 (23.2절)
        log.exception(e, "치명적 오류")
        log.flush()
        bootstate.reset(crash=True)
