# app.py — 웹 오실로스코프·로직 분석기: 수집은 DMA와 PIO, 화면은 휴대폰 브라우저
import asyncio
import gc
import json
from machine import WDT
import wifi                                     # 24장
from microweb import MicroWeb                   # 25장
from settings import Settings, load_secrets     # 28장
from scope.config import DEFAULTS, ADC_RATES, LA_RATES
from scope.adcdma import AdcDma
from scope.logic import Logic
from scope.engine import Engine, nearest, N_MAX, LA_MAX

ADC_PIN, LA_BASE = 26, 2                        # 아날로그 GP26, 로직 GP2~GP9
WDT_MS = 5000

cfg = Settings("/settings.json", DEFAULTS)
eng = Engine(cfg, AdcDma(ADC_PIN), Logic(LA_BASE))
web = MicroWeb()
wake = asyncio.Event()                          # 멈춤 상태에서 "한 번" 요청


@web.route("GET", "/")
async def index(req):
    await web.send_file(req.writer, "/www/index.html")


@web.route("GET", "/api/frame")
def get_frame(req):
    return 200, "application/octet-stream", eng.frame


@web.route("GET", "/api/info")
def get_info(req):
    return eng.info


@web.route("GET", "/api/settings")
def get_settings(req):
    return cfg.data


@web.route("POST", "/api/settings")
def post_settings(req):
    """바꿀 값만 보낸다. 샘플 속도는 고를 수 있는 값 중 가장 가까운 것으로 맞춘다."""
    try:
        new = req.json()
        if "rate" in new:
            new["rate"] = nearest(new["rate"], ADC_RATES)
        if "la_rate" in new:
            new["la_rate"] = nearest(new["la_rate"], LA_RATES)
        if "n" in new:
            new["n"] = max(100, min(int(new["n"]), N_MAX))
        if "la_n" in new:
            new["la_n"] = max(256, min(int(new["la_n"]), LA_MAX))
        for k, lo, hi in (("pre", 0.0, 0.9), ("hyst", 0.0, 1.0), ("level", 0.0, 3.3), ("cols", 10, 800),
                          ("la_trig_ch", -1, 7), ("uart_ch", 0, 7), ("i2c_sda", 0, 7), ("i2c_scl", 0, 7)):
            if k in new:
                new[k] = max(lo, min(new[k], hi))
        if new.get("mode", "analog") not in ("analog", "logic") or \
                new.get("trig", "rise") not in ("rise", "fall", "none"):
            raise ValueError("mode나 trig 값이 틀림")
        cfg.update(new)                         # 이름과 형식을 검사하고 저장한다 (28장)
        if new.get("run"):
            wake.set()                          # 멈춤에서 실행으로: 기다리던 수집 태스크를 깨운다
    except (ValueError, TypeError) as e:
        return 400, "json", json.dumps({"error": str(e)})
    return cfg.data


@web.route("POST", "/api/single")
def single(req):
    wake.set()
    return {"ok": True}


async def scope_task():
    while True:
        if not cfg["run"]:
            await wake.wait()
            wake.clear()
        try:
            await eng.once()
        except Exception as e:                  # 수집이 죽은 채 워치독만 먹이지 않도록 알리고 계속한다
            print("수집 오류:", repr(e))
            eng.info = {"seq": eng.seq, "mode": cfg["mode"], "error": repr(e), "cap_ms": 0, "proc_ms": 0}
            await asyncio.sleep_ms(500)
        gc.collect()
        await asyncio.sleep_ms(20)              # 웹 요청이 끼어들 틈


async def main():
    wdt = WDT(timeout=WDT_MS)
    sec = load_secrets()
    keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname="picoscope")
    asyncio.create_task(keeper.run())
    if cfg["testsig"]:
        from scope.testsig import TestSignals
        asyncio.create_task(TestSignals().run())
    asyncio.create_task(scope_task())
    await web.serve(port=80)
    print("웹 화면: http://picoscope.local 또는 연결된 IP 주소")
    while True:
        await asyncio.sleep_ms(500)
        wdt.feed()


def run():
    asyncio.run(main())
