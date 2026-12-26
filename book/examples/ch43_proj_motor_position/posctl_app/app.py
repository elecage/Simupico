# app.py — 엔코더 모터 위치 제어기: 제어는 하드 타이머 인터럽트, 웹 화면과 감시는 asyncio
import asyncio
import json
import micropython
import network
from machine import WDT
import wifi                                     # 24장
from microweb import MicroWeb                   # 25장
from settings import Settings, load_secrets     # 28장
from posctl import law, logic
from posctl.axis import Axis

micropython.alloc_emergency_exception_buf(100)
PINS = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9,        # TB6612FNG (18장과 같다)
        "enc_a": 18, "enc_b": 19,                       # N20 엔코더
        "estop": 16}                                    # 비상 정지 버튼 (누르면 GND)
WDT_MS = 3000
STALL_CHECKS = 5                                # 0.5초 동안 제어 주기가 한 번도 돌지 않으면 멈춘 것

cfg = Settings("/settings.json", logic.DEFAULTS)
axis = Axis(cfg.data, **PINS)
web = MicroWeb()


def error(status, msg):
    return status, "json", json.dumps({"error": msg})


def body(req):
    try:
        return req.json()
    except ValueError:                          # JSON이 아니다
        return None


@web.route("GET", "/")
async def index(req):
    await web.send_file(req.writer, "/www/index.html")


@web.route("GET", "/api/state")
def state(req):
    try:
        since = int(req.query.get("since", "0"))
    except ValueError:
        return error(400, "since")
    r = axis.report()
    axis.S[law.LATE] = axis.S[law.BUSY] = 0     # 다음 요청까지의 최댓값을 새로 잰다
    r["seq"], r["log"] = axis.samples(since)
    return r


@web.route("POST", "/api/move")
def move(req):
    try:
        deg = logic.check_move(body(req))
    except ValueError as e:
        return error(400, str(e))
    try:
        axis.move_to(deg)                       # 고장 상태면 RuntimeError
    except RuntimeError:
        return error(409, "고장 상태입니다. 원인을 없애고 고장 해제를 누르세요")
    return {"tgt": deg}


@web.route("POST", "/api/stop")
def stop(req):
    axis.stop()
    return {"ok": True}


@web.route("POST", "/api/zero")
def zero(req):
    try:
        axis.zero()
    except RuntimeError:
        return error(409, "멈춘 뒤에 원점을 정하세요")
    return {"ok": True}


@web.route("POST", "/api/clear")
def clear(req):
    if axis.state() != law.FAULTED:
        return error(409, "고장 상태가 아닙니다")
    try:
        axis.clear()
    except RuntimeError as e:
        return error(409, str(e))
    return {"ok": True}


@web.route("GET", "/api/settings")
def get_settings(req):
    return cfg.data


@web.route("POST", "/api/settings")
def post_settings(req):
    try:
        changes = logic.check_settings(body(req))
    except ValueError as e:
        return error(400, str(e))
    if axis.state() != law.IDLE:                # 플래시에 쓰는 동안 인터럽트가 멈춘다 (43.4절)
        return error(409, "정지 상태에서만 바꿀 수 있습니다")
    try:
        cfg.update(changes)                     # 먼저 플래시에 저장한다 (23장의 안전한 저장)
    except OSError:
        return error(500, "저장 실패")
    axis.set_gains(cfg.data)                    # 저장이 끝난 뒤에 적용한다
    return cfg.data


async def watch(wdt):
    """0.1초마다: 감시 카운터 채우기, 제어 주기가 도는지 확인, 워치독 먹이기."""
    last = axis.S[law.TICKS]
    still = 0
    while True:
        await asyncio.sleep_ms(100)
        axis.feed()
        t = axis.S[law.TICKS]
        if t == last and axis.timer:
            still += 1
            if still >= STALL_CHECKS:
                axis.kill(law.F_TIMER)
                print("제어 주기 멈춤: 드라이버를 껐습니다")
        else:
            still = 0
        last = t
        wdt.feed()


async def main():
    network.country("KR")
    network.WLAN(network.WLAN.IF_STA).active(True)  # 무선 칩을 켜는 동안(1초 안팎) 막히므로 제어를 켜기 전에
    axis.start()
    wdt = WDT(timeout=WDT_MS)
    sec = load_secrets()
    keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname="posctl")
    asyncio.create_task(keeper.run())
    await web.serve(port=80)
    print("웹 화면: http://posctl.local 또는 연결된 IP 주소")
    await watch(wdt)


def run():
    try:
        asyncio.run(main())
    finally:
        axis.deinit()
