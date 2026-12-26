// Exercises of chapters 23 to 28: right answers pass, likely mistakes are told.
import { CODE, change, tryAll, type Case } from "./answers.ts";

const FEED = "wdt = WDT(timeout=2000)\nwhile True:\n    wdt.feed()\n";
const WATCHDOG = change("ch23-1", ["import Pin", "import Pin, WDT"], ["while True:\n", FEED]);
const ASK = (add: string) => `total = 0\nwhile True:\n    try:\n        n = int(input())\n    except ValueError:\n        print("숫자가 아닙니다")\n${add}`;
const ALIVE = (test: string) =>
  change("ch23-3", ["wdt = WDT(timeout=3000)\n", 'wdt = WDT(timeout=3000)\nalive = {"blink": False, "sensor": False}\n'], ["        wdt.feed()\n", '        alive["blink"] = True\n'], ["    while button.value():", '    while button.value():\n        alive["sensor"] = True'], ["async def main():\n", `async def guard():\n    while True:\n        if ${test}(alive.values()):\n            wdt.feed()\n        for k in alive:\n            alive[k] = False\n        await asyncio.sleep(1)\n\nasync def main():\n    asyncio.create_task(guard())\n`]);
const KEEP = (rest: string) => change("ch24-1", ["wlan = wifi.connect(SSID, PASSWORD)\nled.on()\nwhile True:\n    time.sleep(1)\n", rest]);
const KST = (now: string, set = "ntptime.settime()\n") => change("ch24-2", ["import wifi\n", "import wifi\nimport ntptime\n"], ["wifi.connect(SSID, PASSWORD)\n", `wifi.connect(SSID, PASSWORD)\n${set}`], ["time.localtime()", now]);
const COUNT = (irq: string) => change("ch25-1", ["count = 0\n", `count = 0\n${irq}\n@app.route("GET", "/count")\ndef show(req):\n    return {"count": count}\n`]);
const LEVEL = (body: string) => change("ch25-2", ['    print(req.query)\n    return {"ok": True}\n', body]);
const POST = (what: string) => change("ch25-3", ["    print(chip_temp())\n", `    ${what}\n`]);
const LAMP = (on: string, press: string) => change("ch26-2", ["def on_message(topic, msg):\n    print(topic, msg)\n", `def show():\n    client.publish("room/lamp", "ON" if led.value() else "OFF", True)\n\ndef on_message(topic, msg):\n${on}`], ["while True:\n", "was = 1\nwhile True:\n"], ["    time.sleep_ms(20)\n", `    now = button.value()\n    if was and not now:\n${press}    was = now\n    time.sleep_ms(20)\n`]);
const DISCOVER = (config: string) => change("ch26-3", ['client.subscribe("room/lamp/set")\n', `client.subscribe("room/lamp/set")\nclient.publish("homeassistant/switch/pico-lamp/config", ${config}, True)\nshow()\n`]);
const CONFIG = '{"name": "Lamp", "unique_id": "pico-lamp", "command_topic": "room/lamp/set", "state_topic": "room/lamp"}';
const DIM = (body: string) => change("ch27-1", [/ {4}# [^\n]*\n {4}return "\?"\n/, body]);
const TELL = (value: string, start = 'char.write(b"\\x00")\n') => change("ch27-2", ["aioble.register_services(service)\n", `aioble.register_services(service)\n${start}`], ["            print(count)\n", `            char.write(${value}, send_update=True)\n`]);
const SAVED = (body: string, start: string) => change("ch28-1", ["period = 500\n", start], ["    global period\n    period = int(req.query[\"ms\"])\n    return {\"ms\": period}\n", body]);
const BELL = change("ch26-1", ["while True:\n", "was = 1\nwhile True:\n"], ['    if button.value() == 0:\n        print("ring")\n', '    now = button.value()\n    if was and not now:\n        client.publish("home/doorbell", "ring")\n    was = now\n']);

const CASES: Record<string, Case> = {
  "ch23-1": {
    right: [[WATCHDOG]],
    wrong: [
      [WATCHDOG.replace("        pass\n", "        wdt.feed()\n"), /3초 안에 다시 시작한다: 보드가 다시 시작하지/],
      [change("ch23-1", ["import Pin", "import Pin, WDT"], ["while True:\n", "wdt = WDT(timeout=2000)\nwhile True:\n"]), /^멀쩡할 때는.*2초에/],
      [WATCHDOG.replace("2000", "8000"), /3초 안에 다시 시작한다: /],
    ],
  },
  "ch23-2": {
    right: [[ASK("    else:\n        total += n\n        print(total)\n")]],
    wrong: [[ASK("        n = 0\n    total = n\n    print(total)\n"), /"-3"을 넣으면 2가/], [CODE("ch23-2").replace("total += int(input())", "total += int(input() or 0)"), /ValueError/]],
  },
  "ch23-3": {
    right: [[ALIVE("all")]],
    wrong: [[ALIVE("any"), /하나가 죽으면.*다시 시작하지 않았/], [CODE("ch23-3").replace("        wdt.feed()\n", ""), /^모두 살아 있으면.*3초에/]],
  },
  "ch24-1": {
    right: [[KEEP("while True:\n    try:\n        wlan = wifi.connect(SSID, PASSWORD)\n        led.on()\n        while wlan.isconnected():\n            time.sleep(0.2)\n    except wifi.WifiError as e:\n        print(e)\n    led.off()\n    time.sleep(1)\n")]],
    wrong: [
      [KEEP("wlan = wifi.connect(SSID, PASSWORD)\nwhile True:\n    led.value(wlan.isconnected())\n    time.sleep(0.2)\n"), /^공유기가 돌아오면/],
      [KEEP("led.on()\nwhile True:\n    time.sleep(1)\n"), /접속하지 않았/],
    ],
  },
  "ch24-2": {
    right: [[KST("time.localtime(time.time() + 9 * 3600)")]],
    wrong: [[KST("time.localtime()"), /한국 시각은 05:26:4\d인데 20:26:4\d/], [KST("time.localtime(time.time() + 9 * 3600)", ""), /한국 시각은 05:/]],
  },
  "ch25-1": {
    right: [[COUNT("last = 0\ndef pressed(pin):\n    global count, last\n    now = time.ticks_ms()\n    if time.ticks_diff(now, last) > 100:\n        count += 1\n    last = now\nimport time\nbutton.irq(pressed, Pin.IRQ_FALLING)\n")]],
    wrong: [[COUNT(""), /7초에 2가 보여야 하는데 0이/]],
  },
  "ch25-2": {
    right: [[LEVEL('    try:\n        v = int(req.query.get("v", ""))\n    except ValueError:\n        return 400, "txt", "number"\n    if not 0 <= v <= 100:\n        return 400, "txt", "0-100"\n    led.duty_u16(v * 65535 // 100)\n    return {"level": v}\n')]],
    wrong: [
      [LEVEL('    v = int(req.query["v"])\n    led.duty_u16(min(65535, v * 65535 // 100))\n    return {"level": v}\n'), /400이 와야 하는데 200이[^]*밝기는 그대로다: .*100%/],
      [LEVEL('    v = int(req.query["v"])\n    if not 0 <= v <= 100:\n        return 400, "txt", "0-100"\n    led.duty_u16(v * 655)\n    return {"level": v}\n'), /400이 와야 하는데 500이/],
    ],
  },
  "ch25-3": {
    right: [[POST('requests.post(URL, json={"temp": chip_temp()}).close()')]],
    wrong: [
      [POST("requests.post(URL, data=str(chip_temp())).close()"), /temp 숫자가 없습니다/],
      [POST('requests.post(URL, json={"temp": chip_temp()}).close()\n    time.sleep(3)'), /^3초마다 보낸다: /],
      [change("ch25-3", ["wifi.connect(SSID, PASSWORD)\n", "wifi.connect(SSID, PASSWORD)\nt = chip_temp()\n"], ["    print(chip_temp())\n", '    requests.post(URL, json={"temp": t}).close()\n']), /45°C인데/],
    ],
  },
  "ch26-1": {
    right: [[BELL]],
    wrong: [[CODE("ch26-1").replace('print("ring")', 'client.publish("home/doorbell", "ring")'), /메시지가 \d+번/], [BELL.replace("home/doorbell", "doorbell"), /home\/doorbell로 온 메시지가 없/]],
  },
  "ch26-2": {
    right: [[LAMP('    led.value(msg == b"ON")\n    show()\n', "        led.toggle()\n        show()\n")]],
    wrong: [
      [LAMP('    led.value(msg == "ON")\n    show()\n', "        led.toggle()\n        show()\n"), /^명령대로/],
      [LAMP('    led.value(msg == b"ON")\n    show()\n', "        led.toggle()\n"), /^바뀔 때마다 상태를 알린다: 7초/],
      [LAMP('    led.value(msg == b"ON")\n    show()\n', "        led.toggle()\n        show()\n").replace(', True)', ")"), /^상태를 남겨 둔다/],
    ],
  },
  "ch26-3": {
    right: [[DISCOVER(`json.dumps(${CONFIG})`)]],
    wrong: [[DISCOVER(`str(${CONFIG})`), /스위치가 생긴다: /], [DISCOVER(`json.dumps(${CONFIG.replace("room/lamp/set", "room/lamp/cmd")})`), /켜고 끌 수 있다: /]],
  },
  "ch27-1": {
    right: [[DIM('    try:\n        v = int(cmd)\n    except ValueError:\n        return "?"\n    if not 0 <= v <= 100:\n        return "?"\n    led.duty_u16(v * 65535 // 100)\n    return str(v) + "%"\n')]],
    wrong: [
      [DIM("    v = int(cmd)\n    led.duty_u16(v * 65535 // 100)\n    return str(v)\n"), /ValueError/],
      [DIM('    if not cmd.isdigit():\n        return "?"\n    v = min(100, int(cmd))\n    led.duty_u16(v * 65535 // 100)\n    return str(v)\n'), /밝기가 그대로다: .*100%/],
      [CODE("ch27-1").replace('NAME = "pico-lamp"', 'NAME = "lamp"'), /^휴대폰이 찾아 연결한다: /],
    ],
  },
  "ch27-2": {
    right: [[TELL("bytes([count])")]],
    wrong: [[TELL("bytes(count)"), /알림: 0x00, 0x0000/], [TELL("bytes([count])", ""), /5초에 읽은 값은 0x00여야 하는데 비어/]],
  },
  "ch28-1": {
    right: [
      [SAVED('    try:\n        cfg.update({"ms": int(req.query["ms"])})\n    except ValueError:\n        return 400, "txt", "number"\n    return {"ms": cfg["ms"]}\n', 'from settings import Settings\ncfg = Settings("/settings.json", {"ms": 500})\n').replace("sleep_ms(period)", 'sleep_ms(cfg["ms"])')],
    ],
    wrong: [
      [SAVED('    global period\n    try:\n        period = int(req.query["ms"])\n    except ValueError:\n        return 400, "txt", "number"\n    return {"ms": period}\n', "period = 500\n"), /^전원을 껐다 켜도 남는다/],
      [CODE("ch28-1"), /400이 와야 하는데 500이/],
    ],
  },
  "ch28-2": {
    right: [[change("ch28-2", ["    return v > VERSION\n", '    parts = lambda x: tuple(int(n) for n in x.split("."))\n    return parts(v) > parts(VERSION)\n'])]],
    wrong: [
      [CODE("ch28-2"), /^높은 버전이면 켜진다/],
      [CODE("ch28-2").replace("v > VERSION", "v != VERSION"), /^같거나 낮으면 꺼져 있다/],
    ],
  },
};
tryAll(CASES);
