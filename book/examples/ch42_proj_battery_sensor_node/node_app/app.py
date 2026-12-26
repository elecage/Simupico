# app.py — 배터리 센서 노드: 깨어나 재고, 모아서 보내고, 다시 잠든다
from machine import Pin, I2C, Timer, unique_id
import binascii
import json
import network
import time
import bootstate                                # 22장
import wifi                                     # 24장
from umqtt.simple import MQTTClient             # 26장 (mip)
from ha_mqtt import HADevice                    # 26장
from thsensor import AHT20                      # 16장
from settings import Settings, load_secrets     # 28장
from battery import Battery, percent            # 42장
from node import store
from node.logic import battery_state, plan, pack, unpack, backoff, NAMES, CRITICAL, NORMAL

BAT_PIN, SDA_PIN, SCL_PIN, DEV_PIN = 28, 20, 21, 17
AWAKE_MAX_MS = 25_000                           # 깨어 있는 시간의 한계: 넘으면 무엇이 멈춘 것이다
WIFI_TIMEOUT_MS = 8_000
MQTT_TIMEOUT_S = 3
DEFAULTS = {
    "broker": "192.168.0.50",
    "measure_s": 600,                           # 10분마다 깨어나 잰다
    "send_every": 3,                            # 3번 재고 한 번 보낸다 (30분마다)
    "low_v": 3.6,                               # 이 아래면 "부족": 덜 자주 깨어난다
    "critical_v": 3.4,                          # 이 아래면 "위험": 무선을 쓰지 않는다
}

t_start = time.ticks_ms()
cfg = Settings("/settings.json", DEFAULTS)
node = "node_" + binascii.hexlify(unique_id()).decode()[-6:]


def _stuck(t):                                  # 하드 인터럽트: 무엇이 멈춰도 여기서 다시 시작한다
    bootstate.reset(crash=True)


def pub(c, topic, msg, retain=False, qos=0):
    c.publish(topic, str(msg).encode(), retain, qos)    # 한글은 bytes로 (26장: umqtt는 글자 수로 길이를 센다)


def ha_device(period_s):
    dev = HADevice(node, "배터리 센서 노드")
    topics = {
        "temp": dev.sensor("temp", "온도", "°C", "temperature"),
        "humidity": dev.sensor("humidity", "습도", "%", "humidity"),
        "battery": dev.sensor("battery", "배터리", "%", "battery"),
        "voltage": dev.sensor("voltage", "배터리 전압", "V", "voltage"),
        "rssi": dev.sensor("rssi", "Wi-Fi 신호", "dBm", "signal_strength"),
        "low": dev.binary_sensor("low", "배터리 부족", "battery"),
    }
    for _, _, c in dev.entities:                # 잠자는 장치: Last Will 대신 "값이 오래되면 사용 불가"
        c.pop("availability_topic")
        c["expire_after"] = period_s * 3
    return dev, topics


def send(readings, v, state, period_s, interval_s):
    """모은 값을 보낸다. 성공하면 True. 실패해도 예외를 밖으로 내보내지 않는다."""
    sec = load_secrets()
    wlan = None
    try:
        wlan = wifi.connect(sec["ssid"], sec["password"], timeout_ms=WIFI_TIMEOUT_MS,
                            hostname=node, verbose=False)
        rssi = wlan.status("rssi")
        dev, tp = ha_device(period_s)
        c = MQTTClient(node, cfg["broker"], user=sec.get("mqtt_user"), password=sec.get("mqtt_password"))
        c.set_callback(lambda topic, msg: None)  # 응답을 기다리다 다른 메시지를 받아도 무시한다 (콜백이 없으면 오류)
        c.connect(timeout=MQTT_TIMEOUT_S)
        for topic, payload in dev.configs():    # 홈 어시스턴트가 다시 시작해도 찾도록 매번 보낸다
            pub(c, topic, payload, retain=True)
        t, rh = unpack(readings[-1])
        pub(c, tp["temp"], "{:.1f}".format(t))
        pub(c, tp["humidity"], "{:.0f}".format(rh))
        pub(c, tp["battery"], str(percent(v)))
        pub(c, tp["voltage"], "{:.2f}".format(v))
        pub(c, tp["rssi"], str(rssi))
        pub(c, tp["low"], "OFF" if state == NORMAL else "ON")
        hist = [unpack(r) for r in readings]    # 오래된 것부터, 측정 간격은 measure_s
        pub(c, dev.base + "/history", json.dumps({"interval_s": interval_s, "values": hist}),
            qos=1)                        # 마지막은 QoS 1: 브로커가 받았다는 응답(PUBACK)을 기다린다
        c.disconnect()                          # 그 앞의 메시지도 같은 연결로 순서대로 갔으므로 모두 도착했다
        return True
    except Exception as e:                      # WifiError, OSError
        print("보내기 실패:", repr(e))
        return False
    finally:                                    # 연결에 실패했어도 무선 칩은 이미 켜져 있다
        w = network.WLAN(network.WLAN.IF_STA)
        w.disconnect()
        w.active(False)                         # 잠들기 전에 무선 칩을 끈다 (22.5절)


def run():
    guard = Timer(mode=Timer.ONE_SHOT, period=AWAKE_MAX_MS, callback=_stuck, hard=True)
    if bootstate.reason in ("power", "soft"):
        store.clear()                           # 처음 켰다: 모은 값도 상태도 없다
    dev_mode = Pin(DEV_PIN, Pin.IN, Pin.PULL_UP).value() == 0

    v = Battery(BAT_PIN, ratio=2.0).volts()
    prev = store.state()
    state = battery_state(v, prev, cfg["low_v"], cfg["critical_v"])
    store.set_state(state)
    try:
        t, rh = AHT20(I2C(0, sda=Pin(SDA_PIN), scl=Pin(SCL_PIN), freq=100_000)).measure()
        store.add(pack(t, rh))
    except OSError as e:
        print("센서 실패:", repr(e))            # 이번 값은 없다. 다음에 다시 잰다
    sleep_s, every = plan(state, cfg)

    n = store.count()
    due = (n > 0 and state != CRITICAL                              # 위험이면 무선을 쓰지 않는다
           and (bootstate.reason == "power" or n >= every))          # 처음 켰을 때, 정한 개수가 모였을 때
    sent = None
    if due and store.skip():
        store.set_skip(store.skip() - 1)        # 지난번 실패: 이번 기회는 건너뛴다
    elif due:
        store.set_fails(store.fails() + 1)      # 먼저 실패로 적어 둔다: 보내다 멈춰 재시작해도 백오프가 된다
        store.set_skip(backoff(store.fails()))
        sent = send(store.items(), v, state, sleep_s * every, sleep_s)
        if sent:
            store.take_all()
            store.set_fails(0)
            store.set_skip(0)
    awake = time.ticks_diff(time.ticks_ms(), t_start)
    print("부팅 {} ({}) 배터리 {:.2f}V {} | 모인 값 {} | 보냄 {} | 깨어 있던 시간 {}ms | {}초 잠듦".format(
        bootstate.boots(), bootstate.reason, v, NAMES[state], store.count(),
        {None: "-", True: "성공", False: "실패"}[sent], awake, sleep_s))
    guard.deinit()
    if dev_mode:
        print("개발 모드: 잠들지 않습니다")
        return
    try:
        bootstate.deepsleep(sleep_s * 1000)
    except Exception:                           # 예: 잠잘 시간이 너무 길다. 깨어 있는 채로 남지 않는다
        bootstate.reset(crash=True)
