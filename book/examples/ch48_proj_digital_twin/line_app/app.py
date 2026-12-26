# app.py — 미니 컨베이어 공정: 벨트 제어(하드 타이머), 부품 추적·배출(asyncio), MQTT로 사건과 상태를 보낸다
import asyncio
import binascii
import json
import time
import micropython
from machine import Pin, WDT, unique_id
import wifi                                     # 24장
from mqtt_link import MQTTLink                  # 26장
from settings import Settings, load_secrets     # 28장
from servo import Servo, load_cal               # 17장
from line import law
from line.config import DEFAULTS
from line.belt import Belt
from line.sensors import Sensors
from line.tracker import Tracker
from line.pusher import Pusher

micropython.alloc_emergency_exception_buf(100)
BELT = {"pwm": 6, "in2": 7, "in1": 8, "stby": 9, "enc_a": 18, "enc_b": 19}     # 43장과 같다
SENSOR_PINS = (2, 3, 4)                         # S1, S2, S3 수신기 (빔이 가려지면 0)
PUSH_PIN = 15
BUTTON_PIN = 16                                 # 시작/정지 (누르면 GND)
WDT_MS = 8000
MQTT_TIMEOUT_S = 1                              # 연결 시도 동안(최대 2초) 메인 루프가 멈춘다. 같은 망의 브로커는 1초면 충분하다

cfg = Settings("/settings.json", DEFAULTS)
sec = load_secrets()                            # /secrets.json: ssid, password, mqtt_user, mqtt_password
node = "line_" + binascii.hexlify(unique_id()).decode()[-6:]
TOP = "factory/{}/".format(cfg["line"])
belt = Belt(cfg.data, **BELT)
sensors = Sensors(SENSOR_PINS)
tracker = Tracker(cfg.data)
pusher = Pusher(Servo(PUSH_PIN, *load_cal("pusher")), cfg.data, rest=cfg["push_rest"], out=cfg["push_out"])
button = Pin(BUTTON_PIN, Pin.IN, Pin.PULL_UP)
st = {"run": False, "sp": cfg["speed"], "ev_seq": 0, "st_seq": 0}


def now_ms_of(t_us):
    """센서 시각(ticks_us)을 피코의 ms 시계로. 트윈은 이 시계로 사건 순서와 간격을 본다."""
    return time.ticks_add(time.ticks_ms(), -(time.ticks_diff(time.ticks_us(), t_us) // 1000))


def on_connect(lk):
    lk.publish(TOP + "status", "online", retain=True)
    geo = {k: cfg[k] for k in ("x_s1", "x_s2", "x_push", "x_s3", "push_ms", "push_hold_ms",
                               "good_len", "match_mm", "speed_max")}
    lk.publish(TOP + "config", json.dumps(geo), retain=True)


link = MQTTLink(node, cfg["broker"], user=sec.get("mqtt_user"), password=sec.get("mqtt_password"),
                keepalive=30, will=(TOP + "status", "offline"), on_connect=on_connect,
                connect_timeout=MQTT_TIMEOUT_S)


def event(ev, t_ms, pos):
    """사건 하나를 보낸다. seq로 트윈이 빠진 사건을 알아챈다."""
    st["ev_seq"] += 1
    ev["seq"] = st["ev_seq"]
    ev["t"] = t_ms
    ev.setdefault("pos", round(pos, 2))
    link.publish(TOP + "event", json.dumps(ev))


def start():
    if belt.state()[0] == law.FAULTED:
        event({"ev": "reject_cmd", "run": True, "why": "fault"}, time.ticks_ms(), belt.pos_mm())
        return False
    belt.run(st["sp"])
    st["run"] = True
    event({"ev": "run", "sp": st["sp"]}, time.ticks_ms(), belt.pos_mm())
    return True


def stop(reason="cmd"):
    belt.stop()
    st["run"] = False
    event({"ev": "stop", "why": reason}, time.ticks_ms(), belt.pos_mm())


def on_cmd(topic, msg):
    """{"run": true|false} {"speed": mm/s} {"clear": true}. 트윈이 제안해도 실물이 범위를 검사한다 (48.5절).
    {"hang": 초}: 설정 debug가 true일 때만. 메인 루프를 일부러 멈춰 감시(R5)를 시험한다 (48.9절)."""
    try:
        c = json.loads(msg)
    except ValueError:
        return
    if not isinstance(c, dict):
        return
    if "speed" in c:
        v = c["speed"]
        if belt.state()[0] == law.FAULTED:
            event({"ev": "reject_cmd", "speed": str(v)[:16], "why": "fault"}, time.ticks_ms(), belt.pos_mm())
        elif type(v) in (int, float) and 20 <= v <= cfg["speed_max"]:
            st["sp"] = float(v)
            if st["run"]:
                belt.run(st["sp"])
            event({"ev": "speed", "sp": st["sp"], "by": str(c.get("by", ""))[:16]}, time.ticks_ms(), belt.pos_mm())
        else:
            event({"ev": "reject_cmd", "speed": str(v)[:16]}, time.ticks_ms(), belt.pos_mm())
    if c.get("clear"):
        belt.clear()
    if c.get("run") is True:
        start()
    elif c.get("run") is False:
        stop()
    if cfg["debug"] and type(c.get("hang")) is int and 0 < c["hang"] <= 10:
        time.sleep(c["hang"])                   # 메인이 멈춘다 → 7초 뒤 벨트가 서고, 8초 뒤 워치독이 다시 시작한다


async def line_task():
    """20ms마다: 센서 에지 → 위치 → 추적, 배출, 정리."""
    fault_seen = False
    last_btn = 1
    while True:
        belt.feed()
        for t_us, idx, blocked in sensors.poll():
            p = belt.pos_at(t_us)
            if p is None:                       # 너무 오래된 에지: 지금 위치로 (정확도가 떨어진다)
                p = belt.pos_mm()
            for ev in tracker.edge(idx, blocked, p):
                event(ev, now_ms_of(t_us), p)
        p = belt.pos_mm()
        for item in tracker.due(p, belt.speed_mm_s()):
            ok = pusher.fire()
            event({"ev": "push", "id": item, "ok": ok}, time.ticks_ms(), p)
        for item in tracker.take_missed():      # 메인이 늦어 배출 위치를 지나쳤다: 밀지 않고 알린다
            event({"ev": "push_missed", "id": item}, time.ticks_ms(), p)
        pusher.update()
        for ev in tracker.expire(p):
            event(ev, time.ticks_ms(), p)
        state, code = belt.state()
        if state == law.FAULTED and not fault_seen:
            st["run"] = False
            event({"ev": "fault", "code": code}, time.ticks_ms(), p)
        fault_seen = state == law.FAULTED
        b = button.value()
        if b == 0 and last_btn == 1:            # 눌린 순간: 시작/정지
            stop("button") if st["run"] else start()
        last_btn = b
        belt.rebase()
        await asyncio.sleep_ms(20)


async def state_task():
    """상태를 state_hz로 보낸다: 벨트 주행 거리, 속도, 출력. 트윈의 모터 모델이 쓴다."""
    while True:
        st["st_seq"] += 1
        S = belt.S
        msg = {"seq": st["st_seq"], "t": time.ticks_ms(), "pos": round(belt.pos_mm(), 2),
               "v": round(belt.speed_mm_s(), 1), "sp": st["sp"] if st["run"] else 0,
               "u": round(belt.duty(), 1), "run": st["run"], "fault": S[law.FAULT],
               "late_us": S[law.LATE], "lost": sensors.lost, "count": tracker.count}
        S[law.LATE] = 0
        if link.connected:                      # 끊긴 동안의 상태는 보관하지 않는다 (보관 칸은 사건에 쓴다)
            link.publish(TOP + "state", json.dumps(msg))
        await asyncio.sleep_ms(1000 // cfg["state_hz"])


async def main():
    wdt = WDT(timeout=WDT_MS)
    keeper = wifi.WifiKeeper(sec["ssid"], sec["password"], hostname=node)
    link.subscribe(TOP + "cmd", on_cmd)
    belt.start()
    asyncio.create_task(keeper.run())
    asyncio.create_task(link.run(lambda: keeper.connected))
    asyncio.create_task(line_task())
    asyncio.create_task(state_task())
    print("공정 시작. 버튼을 누르거나 {}cmd에 {{\"run\": true}}를 보낸다".format(TOP))
    while True:
        await asyncio.sleep_ms(500)
        wdt.feed()


def run():
    try:
        asyncio.run(main())
    finally:
        belt.kill()
