# ch43_irq.py — 같은 제어 계산을 하드 타이머 인터럽트로 돌리고, ch43_async.py와 같은 웹 화면을 띄워 비교한다
# 보드에 /lib/posctl, /www/index.html, /secrets.json이 있어야 한다
import asyncio
import micropython
import wifi                                     # 24장
from microweb import MicroWeb                   # 25장
from settings import load_secrets               # 28장
from posctl import law, logic
from posctl.axis import Axis

micropython.alloc_emergency_exception_buf(100)
axis = Axis(logic.DEFAULTS, pwm=6, in2=7, in1=8, stby=9, enc_a=18, enc_b=19, estop=16)
web = MicroWeb()


@web.route("GET", "/")
async def index(req):
    await web.send_file(req.writer, "/www/index.html")


@web.route("GET", "/api/state")
def state(req):
    r = axis.report()
    r["seq"], r["log"] = 0, []
    return r


async def mover():
    while True:
        for deg in (360, 0):
            try:
                axis.move_to(deg)
            except RuntimeError:                # 고장 상태
                pass
            for _ in range(20):                 # 2초 동안 0.1초마다 감시 카운터를 채운다
                axis.feed()
                await asyncio.sleep_ms(100)


async def report():
    S = axis.S
    while True:
        await asyncio.sleep(2)
        print("가장 늦은 주기 {:.2f}ms · 가장 긴 처리 {:.2f}ms · {}".format(
            S[law.LATE] / 1000, S[law.BUSY] / 1000, logic.FAULT_NAMES[S[law.FAULT]] or "고장 없음"))
        S[law.LATE] = S[law.BUSY] = 0           # 다음 2초를 새로 잰다


async def main():
    sec = load_secrets()
    w = wifi.connect(sec["ssid"], sec["password"])
    print("웹 화면: http://{}".format(wifi.ip(w)))
    await web.serve(port=80)
    axis.start()
    asyncio.create_task(report())
    await mover()


try:
    asyncio.run(main())
finally:
    axis.deinit()
