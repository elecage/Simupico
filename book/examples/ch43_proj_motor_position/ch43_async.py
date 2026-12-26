# ch43_async.py — 같은 제어 계산을 asyncio 태스크로 돌리면서 웹 화면을 띄우고, 제어 주기가 얼마나 늦는지 잰다
# 보드에 /lib/posctl, /www/index.html, /secrets.json이 있어야 한다. 브라우저로 화면을 연 채 지켜본다
import asyncio
import time
from motor import Motor                         # 18장
from encoder_pio import EncoderPIO
import wifi                                     # 24장
from microweb import MicroWeb                   # 25장
from settings import load_secrets               # 28장
from posctl import law, logic

m = Motor(6, 8, 7, 9, min_duty=0.15)
enc = EncoderPIO(18, 19)
S = law.N * [0]
for k, v in logic.gains_to_int(logic.DEFAULTS).items():
    S[k] = v
stat = [0, 0, 0]                                # 주기 수, 가장 늦은 지연(µs), 5ms 넘게 늦은 주기 수
web = MicroWeb()


@web.route("GET", "/")
async def index(req):
    await web.send_file(req.writer, "/www/index.html")


@web.route("GET", "/api/state")
def state(req):
    r = logic.report(S)
    r["seq"], r["log"] = 0, []
    return r


async def control():
    due = time.ticks_us()
    while True:
        due = time.ticks_add(due, logic.TICK_MS * 1000)
        wait = time.ticks_diff(due, time.ticks_us())
        await asyncio.sleep_ms(max(0, wait // 1000))   # 다른 태스크에 차례를 넘긴다
        late = time.ticks_diff(time.ticks_us(), due)
        if late > 10_000:
            due = time.ticks_us()                       # 한 주기 넘게 늦었다: 밀린 주기는 건너뛴다
        stat[0] += 1
        stat[1] = max(stat[1], late)
        if late > 5000:
            stat[2] += 1
        S[law.HB] = logic.HB_TICKS
        u = law.step(S, enc.read(), False)
        if u == 0:
            m.brake()
        else:
            m.speed(u / 10000)


async def mover():
    while True:                                 # 2초마다 0° ↔ 360°
        for deg in (360, 0):
            S[law.TGT] = logic.deg_to_q8(deg)
            await asyncio.sleep(2)


async def report():
    while True:
        await asyncio.sleep(2)
        print("2초 동안 {}주기 · 가장 늦은 주기 {:.1f}ms · 5ms 넘게 늦은 주기 {}회 · {}".format(
            stat[0], stat[1] / 1000, stat[2], logic.FAULT_NAMES[S[law.FAULT]] or "고장 없음"))
        stat[0] = stat[1] = stat[2] = 0


async def main():
    sec = load_secrets()
    w = wifi.connect(sec["ssid"], sec["password"])
    print("웹 화면: http://{}".format(wifi.ip(w)))
    await web.serve(port=80)
    asyncio.create_task(mover())
    asyncio.create_task(report())
    await control()


try:
    asyncio.run(main())
finally:
    m.deinit()
    enc.deinit()
