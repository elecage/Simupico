# app.py — 레이더 스피드건: 빛 게이트가 기록을 시작하고, I/Q 도플러로 구속을, 게이트로 발사각을 잰다
import asyncio
import array
import gc
import json
import time
from machine import WDT
import wifi                                     # 24장
from microweb import MicroWeb                   # 25장
from settings import Settings, load_secrets     # 28장
import safefile                                 # 23장
from speed.config import DEFAULTS
from speed.iqadc import IqAdc
from speed.doppler import Doppler
from speed.gates import Gates
from speed import tracker, launch

GATE_A, GATE_B = list(range(2, 10)), list(range(10, 18))
WDT_MS = 8000                                   # 분석(1~2초)보다 길게
HISTORY = 20

cfg = Settings("/settings.json", DEFAULTS)
adc = IqAdc()
gates = Gates(GATE_A, GATE_B, hard=True)
buf = array.array("H", bytes(4 * cfg["pairs"]))
dop = Doppler(cfg["nfft"], cfg["rate"] // 2, cfg["vmin"], cfg["skew"])
cal = safefile.load_json("/iq_cal.json", None)  # ch47_calib.py가 만든다
if cal and 0.5 < cal["gain"] < 2 and abs(cal["phase"]) < 0.5:   # 터무니없는 값은 쓰지 않는다 (0.5rad ≈ 29°)
    dop.set_cal(cal["gain"], cal["phase"])
web = MicroWeb()
st = {"last": None, "history": [], "state": "준비", "manual": False}


async def analyze(over):
    """기록한 I/Q를 프레임으로 나눠 봉우리를 찾고, 궤적에서 공을 고른다."""
    t0 = time.ticks_ms()
    n = cfg["nfft"]
    frames = []
    for k in range(0, cfg["pairs"] - n + 1, n):
        peaks = dop.frame(buf, k)
        if cfg["flip"]:
            peaks = [(-v, s) for v, s in peaks]
        frames.append((k / dop.fs, peaks))
        await asyncio.sleep_ms(0)               # 프레임마다 양보: 분석 중에도 웹 서버가 답한다
    want = -1 if cfg["want"] == "away" else 1
    ball = tracker.track(frames, want, cfg["snr_db"], cfg["track_dv"], cfg["track_min"])
    shot = {"t": time.time(), "radar": ball, "gate": None, "speed": None, "over": over,
            "proc_ms": time.ticks_diff(time.ticks_ms(), t0),
            "dets": [(round(t, 4), [(round(v, 2), round(s, 1)) for v, s in p]) for t, p in frames]}
    if not st["manual"]:
        shot["gate"] = launch.compute(list(gates.times), len(GATE_A), cfg["gate_d"], cfg["gate_h0"],
                                      cfg["gate_pitch"], diff=lambda a, b: time.ticks_diff(b, a))
    if ball:
        v = ball["speed"]
        if shot["gate"]:                        # 레이더는 시선 방향의 속도만 잰다 → 발사각으로 되돌린다
            v = launch.radar_speed(v, shot["gate"], cfg["radar_back"], cfg["gate_x"], cfg["gate_d"],
                                   cfg["radar_h"])
        shot["speed"] = v
    elif shot["gate"]:
        shot["speed"] = shot["gate"]["speed"]
    return shot


async def capture(manual=False):
    st["manual"] = manual
    st["state"] = "기록 중"
    adc.start(buf, cfg["rate"])                 # 게이트 앞 면이 가려진 직후부터 256ms
    while adc.busy():
        await asyncio.sleep_ms(5)
    over = adc.stop()                           # True: DMA가 늦어 FIFO가 넘쳤다
    t_end = time.ticks_ms()
    while not manual and not gates.done() and time.ticks_diff(time.ticks_ms(), t_end) < 100:
        await asyncio.sleep_ms(5)
    st["state"] = "분석 중"
    await asyncio.sleep_ms(0)
    shot = await analyze(over)
    st["last"] = shot
    rec = {"t": shot["t"], "speed": shot["speed"], "angle": shot["gate"]["angle"] if shot["gate"] else None}
    st["history"] = ([rec] + st["history"])[:HISTORY]
    gc.collect()


async def shot_task():
    while True:
        gates.arm()
        st["state"] = "준비"
        while not gates.hit_a() and not st.get("go"):
            await asyncio.sleep_ms(1)           # 앞 면이 가려지면 바로 기록을 시작한다
        manual = bool(st.pop("go", False))
        try:
            await capture(manual)
            st["state"] = "결과"
        except Exception as e:                  # 한 번의 실패로 측정이 멈추지 않게 (R4)
            st["state"] = "오류: " + repr(e)
            adc.stop()
        await asyncio.sleep_ms(1000)            # 공이 지나간 뒤 남은 움직임을 무시한다


@web.route("GET", "/")
async def index(req):
    await web.send_file(req.writer, "/www/index.html")


@web.route("GET", "/api/last")
def last(req):
    return {"state": st["state"], "shot": st["last"]}


@web.route("GET", "/api/history")
def history(req):
    return st["history"]


@web.route("POST", "/api/trigger")
def trigger(req):
    st["go"] = True                             # 게이트 없이 지금 기록 (손으로 던지기 시험)
    return {"ok": True}


async def main():
    wdt = WDT(timeout=WDT_MS)
    sec = load_secrets()
    keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname="speedgun")
    asyncio.create_task(keeper.run())
    asyncio.create_task(shot_task())
    await web.serve(port=80)
    print("웹 화면: http://speedgun.local 또는 연결된 IP 주소")
    while True:
        await asyncio.sleep_ms(500)
        wdt.feed()


def run():
    asyncio.run(main())
