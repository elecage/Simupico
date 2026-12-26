// Chapters 23 to 28: watchdog, Wi-Fi, HTTP, MQTT, Bluetooth and remote care.
import { t } from "../i18n";
import { during, first, long, press, s, type, typed, uses, type Lesson } from "./common";
import type { Rec } from "./record";

const WIFI = `from machine import Pin\nimport time\nimport wifi\nfrom secrets import SSID, PASSWORD\n\n`;
const button = `button = Pin(17, Pin.IN, Pin.PULL_UP)    # ${t("누르면 0")}\n`;

/** Started again only between two times, `n` times. */
const restarts = (n: number, from: number, to: number) => (r: Rec) => {
  const again = r.raw.starts.slice(1);
  const wrong = again.find((at) => at < from || at > to);
  if (wrong !== undefined) return t("{at}초에 보드가 다시 시작했습니다.", { at: s(wrong) });
  return again.length >= n ? null : t("보드가 다시 시작하지 않았습니다.");
};

/** Blinks between two times, each time on for about `half` ms (0: any). */
const blinks = (id: string, from: number, to: number, half = 0) => (r: Rec) => {
  const p = r.pulses(id).filter((x) => x.from >= from && x.to <= to);
  const at = { from: s(from), to: s(to) };
  if (p.length < 3) return t("{from}~{to}초에 깜빡인 횟수: {n}", { ...at, n: p.length });
  const bad = half ? p.find((x) => Math.abs(long(x) - half) > 40) : undefined;
  return bad ? t("{at}초에는 {n}초 동안 켜져 있었습니다.", { at: s(bad.from), n: s(long(bad)) }) : null;
};

/** The phone asked at `at`: the status it must get. */
const status = (at: number, want: number) => (r: Rec) => {
  const a = r.answer(at);
  if (a?.status == null) return t("{at}초에 휴대폰이 연 {path}에 답이 없었습니다.", { at: s(at), path: a?.path ?? "/" });
  return a.status === want ? null : t("{at}초의 {path}에는 상태 코드 {want|이/가} 와야 하는데 {n|이/가} 왔습니다.", { at: s(at), path: a.path, want, n: a.status });
};

/** The number the phone's browser must see. */
const shows = (at: number, want: number) => (r: Rec) => {
  const bad = status(at, 200)(r);
  if (bad) return bad;
  const n = r.answer(at)!.body.replace(/<[^>]*>/g, " ").match(/\d+/)?.[0];
  return Number(n) === want && n ? null : t("{at}초에 {want|이/가} 보여야 하는데 {got|이/가} 왔습니다.", { at: s(at), want, got: n ?? `"${r.answer(at)!.body.slice(0, 40)}"` });
};

const bright = (id: string, want: number, from: number, to: number) => (r: Rec) => {
  const got = r.level(id, from, to);
  return Math.abs(got - want) < 0.06 ? null : t("{at}초 무렵의 밝기는 {n}%입니다.", { at: s(from), n: Math.round(got * 100) });
};

/** Payloads at the home broker under a topic; `from` leaves out what was before. */
const sent = (r: Rec, topic: string, from = 0, to = Infinity) => r.raw.net.mqtt.filter(([at, name]) => name === topic && at >= from && at < to);

/** The state published after each time. */
const states = (topic: string, list: [at: number, until: number, want: string][]) => (r: Rec) => {
  for (const [at, until, want] of list) {
    const last = sent(r, topic, at, until).at(-1);
    if (!last) return t("{at}초 뒤에 {topic|으로/로} 온 메시지가 없습니다.", { at: s(at), topic });
    if (last[2] !== want) return t("{at}초 뒤의 {topic}: {want|이/가} 와야 하는데 {got|이/가} 왔습니다.", { at: s(at), topic, want, got: last[2] || '""' });
  }
  return null;
};

const joined = (r: Rec) => (r.raw.net.joined.some(([, on]) => on) ? null : t("공유기에 접속하지 않았습니다."));

/** Seconds of a day as HH:MM:SS. */
const clock = (sec: number) => new Date(((sec % 86400) + 86400) * 1000).toISOString().slice(11, 19);

const WEB = `${WIFI.replace("import time\n", "import asyncio\n")}from microweb import MicroWeb\n\napp = MicroWeb()\n`;
const SERVE = `\nasync def main():\n    wifi.connect(SSID, PASSWORD)\n    await app.serve(port=80)\n    while True:\n        await asyncio.sleep(10)\n\nasyncio.run(main())\n`;
const MQTT = `${WIFI.replace("SSID, PASSWORD", "SSID, PASSWORD, MQTT_USER, MQTT_PASSWORD")}from umqtt.simple import MQTTClient\n\nBROKER = "192.168.0.50"    # ${t("집 서버")}\n\n`;
const JOIN = (id: string) => `wifi.connect(SSID, PASSWORD)\nclient = MQTTClient("${id}", BROKER, user=MQTT_USER, password=MQTT_PASSWORD, keepalive=60)\n`;
const LAMP = `${MQTT}led = Pin(15, Pin.OUT)\n${button}\ndef on_message(topic, msg):\n    print(topic, msg)\n\n${JOIN("pico-lamp")}client.set_callback(on_message)\nclient.connect()\nclient.subscribe("room/lamp/set")\n\nwhile True:\n    client.check_msg()\n    time.sleep_ms(20)\n`;
const BLE = (name: string) => `import asyncio\nimport bluetooth\nimport aioble\nfrom machine import Pin, PWM\n\nNAME = "${name}"\n`;

const SUMS: [number, string, string | number][] = [[1000, "5", 5], [2000, "abc", t("숫자")], [3000, "-3", 2], [4000, "", t("숫자")], [5000, "10", 12]];

export const NETWORK: Lesson[] = [
  // ------------------------------------------------------------------ 23
  {
    id: "ch23-1",
    title: t("멈추면 스스로 다시 켜지기"),
    goal: t("이 프로그램은 버튼을 누르고 있으면 멈춥니다. 센서가 답하지 않아 while 문을 빠져나오지 못하는 고장을 흉내 낸 것입니다. 워치독을 달아, 3초 넘게 멈추면 보드가 스스로 다시 시작하게 하세요. 잘 돌고 있을 때는 다시 시작하면 안 됩니다."),
    hints: [
      t("machine.WDT(timeout=2000)을 한 번 만들면 그때부터 2초 안에 feed()를 호출해야 합니다."),
      t("feed()는 깜빡임이 한 번 돌 때마다 호출합니다. 멈추는 while 안에서 호출하면 멈춘 것을 알아챌 수 없습니다."),
    ],
    circuit: "button",
    code: `from machine import Pin\nimport time\n\nled = Pin(15, Pin.OUT)\n${button}\nwhile True:\n    led.toggle()\n    time.sleep(0.25)\n    while button.value() == 0:    # ${t("고장 흉내: 여기서 멈춘다")}\n        pass\n`,
    seconds: 14,
    script: [press(4000, 4500)],
    needs: ["led15"],
    checks: [
      { label: t("멀쩡할 때는 다시 시작하지 않는다"), test: (r) => (r.raw.starts[1] < 4000 ? restarts(0, 4000, Infinity)(r) : null) },
      { label: t("멈추면 3초 안에 다시 시작한다"), test: (r) => (r.raw.starts[1] <= 7300 ? null : r.raw.starts[1] ? restarts(1, 0, 7300)(r) : t("보드가 다시 시작하지 않았습니다.")) },
      { label: t("고장이 풀리면 다시 깜빡인다"), test: blinks("led15", 9500, 14000) },
    ],
  },
  {
    id: "ch23-2",
    title: t("엉뚱한 말에도 멈추지 않기"),
    goal: t("한 줄에 하나씩 정수를 받아 지금까지의 합을 출력하는 프로그램입니다. 지금은 숫자가 아닌 글자를 넣으면 오류로 끝납니다. 그럴 때는 '숫자가 아닙니다'를 출력하고, 합은 그대로 둔 채 다음 줄을 기다리게 하세요."),
    hints: [t("int()는 숫자가 아닌 글자를 받으면 ValueError를 냅니다."), t("try 안에서 int()를 호출하고 except ValueError에서 안내를 출력합니다. 합에 더하는 일은 오류가 없을 때만 합니다.")],
    circuit: "button",
    code: `total = 0\nwhile True:\n    total += int(input())\n    print(total)\n`,
    seconds: 7,
    script: type(SUMS),
    checks: [
      { label: t("숫자가 아니면 알려 준다"), test: typed(SUMS.filter((x) => typeof x[2] === "string")) },
      { label: t("합을 이어서 센다"), test: typed(SUMS.filter((x) => typeof x[2] === "number")) },
    ],
  },
  {
    id: "ch23-3",
    title: t("모두 살아 있을 때만"),
    goal: t("태스크 둘이 함께 도는 프로그램에서 버튼을 누르면 sensor 태스크만 죽습니다. 지금은 blink 태스크가 워치독에 feed()를 호출해서 보드는 멀쩡한 줄 압니다. 두 태스크가 모두 살아 있을 때만 feed()를 호출하게 고쳐, 하나라도 죽으면 5초 안에 다시 시작하게 하세요."),
    hints: [
      t("태스크마다 '살아 있음'을 적는 자리를 하나씩 둡니다. 예: alive = {\"blink\": False, \"sensor\": False}. 각 태스크는 한 바퀴 돌 때마다 자기 자리를 True로 바꿉니다."),
      t("셋째 태스크가 1초마다 모두 True인지 보고, 그렇다면 feed()를 호출한 다음 모두 False로 되돌립니다."),
    ],
    circuit: "button",
    code: `from machine import Pin, WDT\nimport asyncio\n\nled = Pin(15, Pin.OUT)\n${button}wdt = WDT(timeout=3000)\n\nasync def blink():\n    while True:\n        led.toggle()\n        wdt.feed()\n        await asyncio.sleep_ms(300)\n\nasync def sensor():\n    while button.value():    # ${t("고장 흉내: 누르면 이 태스크만 끝난다")}\n        await asyncio.sleep_ms(50)\n\nasync def main():\n    asyncio.create_task(sensor())\n    await blink()\n\nasyncio.run(main())\n`,
    seconds: 15,
    script: [press(5000, 300)],
    needs: ["led15"],
    checks: [
      { label: t("모두 살아 있으면 다시 시작하지 않는다"), test: (r) => { const at = r.raw.starts.slice(1).find((x) => x < 5000 || x > 10_400); return at === undefined ? null : t("{at}초에 보드가 다시 시작했습니다.", { at: s(at) }); } },
      { label: t("하나가 죽으면 5초 안에 다시 시작한다"), test: (r) => (r.raw.starts.some((x) => x >= 5000 && x <= 10_400) ? null : t("보드가 다시 시작하지 않았습니다.")) },
      { label: t("LED는 계속 깜빡인다"), test: first(blinks("led15", 0, 5000), blinks("led15", 10_500, 15_000)) },
    ],
  },
  // ------------------------------------------------------------------ 24
  {
    id: "ch24-1",
    title: t("접속 표시등"),
    goal: t("Wi-Fi에 접속해 있는 동안만 GP15의 LED를 켜세요. 공유기가 꺼지면 LED도 꺼지고, 공유기가 돌아오면 스스로 다시 접속해 LED를 켭니다."),
    hints: [
      t("접속한 뒤에도 wlan.isconnected()를 되풀이해서 봅니다. 공유기가 꺼진 것을 알아채는 데 3초쯤 걸립니다."),
      t("wifi.connect()는 접속하지 못하면 wifi.WifiError를 냅니다. try로 받고 1초 쉰 다음 다시 호출합니다."),
    ],
    circuit: "button",
    code: `${WIFI}led = Pin(15, Pin.OUT)\n\nwlan = wifi.connect(SSID, PASSWORD)\nled.on()\nwhile True:\n    time.sleep(1)\n`,
    secrets: true,
    seconds: 26,
    script: [{ at: 7000, router: false }, { at: 14_000, router: true }],
    needs: ["led15"],
    checks: [
      { label: t("접속하면 켜진다"), test: first(joined, during("led15", true, [[4000, 7000]])) },
      { label: t("공유기가 꺼지면 꺼진다"), test: during("led15", false, [[11_600, 14_000]]) },
      { label: t("공유기가 돌아오면 다시 켜진다"), test: during("led15", true, [[22_000, 26_000]]) },
    ],
  },
  {
    id: "ch24-2",
    title: t("한국 시각"),
    goal: t("인터넷에서 시각을 받아 한국 시각을 1초에 한 번 14:05:09처럼 출력하세요. 시, 분, 초는 모두 두 자리입니다."),
    hints: [
      t("ntptime.settime()이 보드의 시계를 맞춥니다. 이때 시계는 한국보다 9시간 느린 세계 표준시(UTC)입니다."),
      t("time.time()에 9시간을 초로 바꾼 값을 더해 time.localtime()에 넣습니다. 돌려받은 값의 3, 4, 5번이 시, 분, 초입니다. 시에만 9를 더하면 저녁에 24가 넘습니다."),
    ],
    circuit: "button",
    code: `${WIFI}wifi.connect(SSID, PASSWORD)\n\nwhile True:\n    now = time.localtime()\n    print("{:02d}:{:02d}:{:02d}".format(now[3], now[4], now[5]))\n    time.sleep(1)\n`,
    secrets: true,
    seconds: 10,
    script: [],
    checks: [
      {
        label: t("한국 시각이 나온다"),
        test: (r) => {
          const said = r.lines.flatMap((l) => { const m = /\b(\d\d):(\d\d):(\d\d)\b/.exec(l.text); return m ? [{ at: l.at, text: m[0], sec: Number(m[1]) * 3600 + Number(m[2]) * 60 + Number(m[3]) }] : []; });
          if (said.length < 4) return t("시각이 나온 줄이 {n}개입니다.", { n: said.length });
          for (const x of said) {
            const want = r.raw.net.wall + x.at / 1000 + 9 * 3600;
            const off = (((x.sec - want) % 86400) + 86400) % 86400;
            if (off > 2 && off < 86400 - 3) return t("한국 시각은 {want}인데 {got|이/가} 나왔습니다.", { want: clock(want), got: x.text });
          }
          return null;
        },
      },
      { label: t("인터넷에서 시각을 받는다"), test: uses(/ntptime|sync_ntp/, t("ntptime을 쓰는 곳이 보이지 않습니다.")) },
    ],
  },
  // ------------------------------------------------------------------ 25
  {
    id: "ch25-1",
    title: t("버튼 횟수를 보여 주는 웹 페이지"),
    goal: t("휴대폰의 브라우저로 피코의 /count를 열면 지금까지 버튼을 누른 횟수가 보이게 하세요. 처음에는 0입니다."),
    hints: [
      t("웹 서버를 돌리면서 버튼도 세야 합니다. button.irq()로 세거나, 버튼을 보는 asyncio 태스크를 하나 더 만듭니다."),
      t("@app.route(\"GET\", \"/count\")를 붙인 함수가 {\"count\": count}를 돌려주면 됩니다."),
    ],
    circuit: "button",
    code: `${WEB}${button}count = 0\n\n@app.route("GET", "/")\ndef index(req):\n    return {"hello": "pico"}\n${SERVE}`,
    secrets: true,
    seconds: 12,
    script: [{ at: 4000, web: "/count" }, press(5000), press(6000), { at: 7000, web: "/count" }, press(8000, 700), { at: 10_000, web: "/count" }],
    checks: [
      { label: t("처음에는 0이 보인다"), test: shows(4000, 0) },
      { label: t("누른 만큼 늘어난다"), test: first(shows(7000, 2), shows(10_000, 3)) },
    ],
  },
  {
    id: "ch25-2",
    title: t("브라우저로 밝기 바꾸기"),
    goal: t("휴대폰에서 /level?v=30을 열면 GP15의 LED가 30% 밝기가 되게 하세요. v는 0부터 100까지입니다. 숫자가 아니거나 범위를 벗어나면 상태 코드 400으로 답하고 밝기는 그대로 둡니다."),
    hints: [
      t("주소의 ? 뒤에 있는 값은 req.query.get(\"v\", \"\")로 읽습니다. 글자이므로 int()로 바꿉니다."),
      t("return 400, \"txt\", \"0-100\"처럼 쓰면 상태 코드 400으로 답합니다. 듀티는 값을 검사한 다음에 바꿉니다."),
    ],
    circuit: "button",
    code: `${WEB.replace("import Pin", "import Pin, PWM")}led = PWM(Pin(15), freq=1000, duty_u16=0)\n\n@app.route("GET", "/level")\ndef level(req):\n    print(req.query)\n    return {"ok": True}\n${SERVE}`,
    secrets: true,
    seconds: 13,
    script: [{ at: 4000, web: "/level?v=30" }, { at: 6000, web: "/level?v=150" }, { at: 8000, web: "/level?v=abc" }, { at: 10_000, web: "/level?v=100" }],
    needs: ["led15"],
    checks: [
      { label: t("넣은 밝기가 된다"), test: first(status(4000, 200), bright("led15", 0.3, 4500, 5900), status(10_000, 200), bright("led15", 1, 10_500, 12_900)) },
      { label: t("이상한 값에는 400으로 답한다"), test: first(status(6000, 400), status(8000, 400)) },
      { label: t("그때 밝기는 그대로다"), test: first(bright("led15", 0.3, 6500, 7900), bright("led15", 0.3, 8500, 9900)) },
    ],
  },
  {
    id: "ch25-3",
    title: t("온도를 PC로 보내기"),
    goal: t("칩 온도를 3초마다 PC의 http://192.168.0.10:8000/data로 보내세요. POST로 {\"temp\": 27.3} 같은 JSON을 보냅니다."),
    hints: [t("requests.post(주소, json={...})가 사전을 JSON으로 바꿔 보냅니다."), t("받은 응답은 close()로 닫아야 메모리가 새지 않습니다.")],
    circuit: "button",
    code: `${WIFI.replace("import Pin", "import ADC")}import requests\n\nURL = "http://192.168.0.10:8000/data"\nsensor = ADC(ADC.CORE_TEMP)\n\ndef chip_temp():\n    v = sensor.read_u16() * 3.3 / 65535\n    return 27 - (v - 0.706) / 0.001721\n\nwifi.connect(SSID, PASSWORD)\nwhile True:\n    print(chip_temp())\n    time.sleep(3)\n`,
    secrets: true,
    seconds: 16,
    script: [{ at: 50, set: ["pico", "temp", 25] }, { at: 8000, set: ["pico", "temp", 45] }],
    checks: [
      {
        label: t("PC가 JSON으로 받는다"),
        test: (r) => {
          const got = r.raw.net.pc;
          if (!got.length) return t("PC에 온 것이 없습니다.");
          const bad = got.find(([, text]) => { try { return typeof JSON.parse(text).temp !== "number"; } catch { return true; } });
          return bad ? t("PC가 받은 것에 temp 숫자가 없습니다: {got}", { got: bad[1].slice(0, 60) }) : null;
        },
      },
      {
        label: t("3초마다 보낸다"),
        test: (r) => {
          const at = r.raw.net.pc.map((x) => x[0]);
          if (at.length < 4) return t("PC가 {n}번 받았습니다.", { n: at.length });
          const bad = at.slice(1).map((x, i) => x - at[i]).find((g) => Math.abs(g - 3000) > 400);
          return bad === undefined ? null : t("{n}초 만에 다음 값이 왔습니다.", { n: s(bad) });
        },
      },
      {
        label: t("그때의 온도를 보낸다"),
        test: (r) => {
          for (const [at, text] of r.raw.net.pc) {
            if (at > 7900 && at < 8300) continue;
            const want = at < 8000 ? 25 : 45;
            const got = Number(/-?\d+(\.\d+)?/.exec(text)?.[0]);
            if (!(Math.abs(got - want) < 4)) return t("{at}초의 온도는 {want}°C인데 {n|이/가} 왔습니다.", { at: s(at), want, n: got });
          }
          return r.raw.net.pc.length ? null : t("PC에 온 것이 없습니다.");
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 26
  {
    id: "ch26-1",
    title: t("초인종을 MQTT로 알리기"),
    goal: t("버튼을 누를 때마다 집 서버의 MQTT 브로커에 토픽 home/doorbell로 ring을 한 번 발행하세요. 오래 누르고 있어도 한 번입니다."),
    hints: [t("client.publish(\"home/doorbell\", \"ring\")으로 발행합니다."), t("조금 전에는 1이었는데 지금은 0일 때가 누른 순간입니다. 6장에서 쓴 방법입니다.")],
    circuit: "button",
    code: `${MQTT}${button}\n${JOIN("pico-bell")}client.connect()\n\nwhile True:\n    if button.value() == 0:\n        print("ring")\n    time.sleep_ms(20)\n`,
    secrets: true,
    seconds: 11,
    script: [press(5000), press(7000, 1200), press(9500)],
    checks: [
      { label: t("누르면 ring이 온다"), test: states("home/doorbell", [[5000, 6500, "ring"], [7000, 9400, "ring"], [9500, 11_000, "ring"]]) },
      { label: t("누를 때마다 한 번이다"), test: (r) => { const n = sent(r, "home/doorbell").length; return n === 3 ? null : t("세 번 눌렀는데 메시지가 {n}번 왔습니다.", { n }); } },
    ],
  },
  {
    id: "ch26-2",
    title: t("어디서 켜도 상태가 맞는 전등"),
    goal: t("토픽 room/lamp/set으로 ON이나 OFF가 오면 GP15의 LED를 그대로 바꾸고, GP17의 버튼을 누르면 LED를 뒤집으세요. 어느 쪽으로 바뀌든 새 상태를 room/lamp에 ON이나 OFF로 발행합니다. 나중에 접속한 앱도 상태를 알 수 있게 retain으로 남깁니다."),
    hints: [
      t("받은 msg는 bytes이므로 msg == b\"ON\"처럼 비교합니다."),
      t("LED를 바꾸고 상태를 발행하는 일을 함수 하나로 만들어 두 곳에서 호출합니다. publish()의 셋째 인자가 True이면 retain입니다."),
    ],
    circuit: "button",
    code: LAMP,
    secrets: true,
    seconds: 13,
    script: [{ at: 5000, mqtt: ["room/lamp/set", "ON"] }, press(7000), { at: 9000, mqtt: ["room/lamp/set", "ON"] }, { at: 11_000, mqtt: ["room/lamp/set", "OFF"] }],
    needs: ["led15"],
    checks: [
      { label: t("명령대로 켜지고 꺼진다"), test: first(during("led15", true, [[5500, 6900], [9500, 10_900]]), during("led15", false, [[11_500, 12_900]])) },
      { label: t("버튼으로도 바뀐다"), test: during("led15", false, [[7500, 8900]]) },
      { label: t("바뀔 때마다 상태를 알린다"), test: states("room/lamp", [[5000, 7000, "ON"], [7000, 9000, "OFF"], [9000, 11_000, "ON"], [11_000, 13_000, "OFF"]]) },
      { label: t("상태를 남겨 둔다"), test: (r) => { const list = sent(r, "room/lamp"); return list.length && list.every((m) => m[3]) ? null : t("room/lamp에 retain으로 발행한 메시지가 없거나 섞여 있습니다."); } },
    ],
  },
  {
    id: "ch26-3",
    title: t("홈 어시스턴트에 스스로 등록하기"),
    goal: t("지난 실습의 전등이 홈 어시스턴트에 스위치로 저절로 나타나게 하세요. 켜지면 설정을 JSON으로 homeassistant/switch/pico-lamp/config에 retain으로 발행합니다. 그런 다음 홈 어시스턴트에서 켜고 끕니다."),
    hints: [
      t("설정에는 name, unique_id, command_topic(명령을 받을 토픽), state_topic(상태를 알릴 토픽)이 필요합니다."),
      t("json.dumps()로 사전을 글자로 바꿔 발행합니다. 등록한 다음 지금 상태도 한 번 발행하면 화면에 바로 보입니다."),
    ],
    circuit: "button",
    code: LAMP.replace("import time\n", "import json\nimport time\n").replace(`    print(topic, msg)\n`, `    led.value(msg == b"ON")\n    show()\n`).replace("def on_message", `def show():\n    client.publish("room/lamp", "ON" if led.value() else "OFF", True)\n\ndef on_message`),
    secrets: true,
    seconds: 12,
    script: [{ at: 6000, home: true }, { at: 9000, home: false }],
    needs: ["led15"],
    checks: [
      { label: t("홈 어시스턴트에 스위치가 생긴다"), test: (r) => (r.raw.net.entities.some((e) => e.component === "switch") ? null : t("homeassistant/switch/…/config로 온 설정이 없거나 JSON이 아닙니다.")) },
      { label: t("홈 어시스턴트에서 켜고 끌 수 있다"), test: first(during("led15", true, [[6500, 8900]]), during("led15", false, [[9500, 11_900]])) },
      { label: t("홈 어시스턴트가 상태를 안다"), test: (r) => { const e = r.raw.net.entities.find((x) => x.component === "switch"); return e?.state === "OFF" ? null : t("홈 어시스턴트가 아는 상태: {got}", { got: e?.state ?? t("없음") }); } },
    ],
  },
  // ------------------------------------------------------------------ 27
  {
    id: "ch27-1",
    title: t("휴대폰 글자로 밝기 바꾸기"),
    goal: t("휴대폰 앱이 BLE로 30을 쓰면 GP15의 LED를 30% 밝기로 바꾸고 30%라고 답하세요. 0부터 100까지의 숫자가 아니면 밝기는 그대로 두고 물음표(?)로 답합니다."),
    hints: [t("handle()이 받는 cmd는 글자입니다. int()로 바꾸다가 ValueError가 나면 \"?\"를 돌려줍니다."), t("LED의 듀티는 0부터 65535까지입니다. 값 * 65535 // 100으로 바꿉니다.")],
    circuit: "led",
    code: `${BLE("pico-lamp")}SERVICE = bluetooth.UUID("6E400001-B5A3-F393-E0A9-E50E24DCCA9E")\nservice = aioble.Service(SERVICE)\nrx = aioble.Characteristic(service, bluetooth.UUID("6E400002-B5A3-F393-E0A9-E50E24DCCA9E"), write=True, capture=True)\ntx = aioble.Characteristic(service, bluetooth.UUID("6E400003-B5A3-F393-E0A9-E50E24DCCA9E"), notify=True)\naioble.register_services(service)\n\nled = PWM(Pin(15), freq=1000, duty_u16=0)\n\ndef handle(cmd):\n    # ${t("여기를 고치세요: 앱에 보낼 답을 돌려준다")}\n    return "?"\n\nasync def main():\n    while True:\n        conn = await aioble.advertise(250_000, name=NAME, services=[SERVICE])\n        while conn.is_connected():\n            try:\n                _, data = await rx.written(timeout_ms=1000)\n            except asyncio.TimeoutError:\n                continue\n            tx.notify(conn, handle(data.decode()).encode())\n\nasyncio.run(main())\n`,
    seconds: 13,
    script: [{ at: 1000, phone: "pico-lamp" }, { at: 5000, ble: "30" }, { at: 7000, ble: "bright" }, { at: 9000, ble: "250" }, { at: 11_000, ble: "80" }],
    needs: ["led15"],
    checks: [
      { label: t("휴대폰이 찾아 연결한다"), test: (r) => (r.heard().some((x) => x.how === "found") ? null : t("휴대폰이 찾는 이름은 {name}인데 보이지 않습니다.", { name: "pico-lamp" })) },
      { label: t("쓴 밝기가 된다"), test: first(bright("led15", 0.3, 5500, 6900), bright("led15", 0.8, 11_500, 12_900)) },
      { label: t("이상한 글자에는 밝기가 그대로다"), test: first(bright("led15", 0.3, 7500, 8900), bright("led15", 0.3, 9500, 10_900)) },
      {
        label: t("앱에 답을 보낸다"),
        test: (r) => {
          for (const [at, want] of [[5000, "30"], [7000, "?"], [9000, "?"], [11_000, "80"]] as const) {
            const got = r.heard(at, at + 1900).map((x) => x.text).join(" ");
            if (!got) return t("{at}초에 쓴 글자에 답이 없습니다.", { at: s(at) });
            if (!got.includes(want)) return t("{at}초에 쓴 글자에는 {want|이/가} 와야 하는데 {got|이/가} 왔습니다.", { at: s(at), want, got });
          }
          return null;
        },
      },
    ],
  },
  {
    id: "ch27-2",
    title: t("버튼 횟수를 알려 주는 기기"),
    goal: t("버튼을 누른 횟수를 BLE 특성 하나에 1바이트로 담으세요. 휴대폰이 언제 읽어도 지금 횟수가 나오고, 누를 때마다 연결된 휴대폰에 새 횟수를 알림으로 보냅니다."),
    hints: [t("특성의 write(값, send_update=True)는 값을 바꾸고 연결된 기기에 알림도 보냅니다. 켜질 때 0도 한 번 써 둡니다."), t("1바이트로 바꾸려면 bytes([count])라고 씁니다. bytes(count)는 0이 count개 있는 다른 값입니다.")],
    circuit: "button",
    code: `${BLE("pico-count").replace(", PWM", "")}SERVICE = bluetooth.UUID("12345678-0000-4000-8000-000000000001")\nservice = aioble.Service(SERVICE)\nchar = aioble.Characteristic(service, bluetooth.UUID("12345678-0000-4000-8000-000000000002"), read=True, notify=True)\naioble.register_services(service)\n\n${button}\nasync def watch():\n    count = 0\n    was = 1\n    while True:\n        now = button.value()\n        if was and not now:\n            count += 1\n            print(count)\n        was = now\n        await asyncio.sleep_ms(20)\n\nasync def main():\n    asyncio.create_task(watch())\n    while True:\n        conn = await aioble.advertise(250_000, name=NAME, services=[SERVICE])\n        await conn.disconnected(timeout_ms=None)\n\nasyncio.run(main())\n`,
    seconds: 11,
    script: [{ at: 1000, phone: "pico-count" }, { at: 5000, read: true }, press(6000), press(7500), { at: 9000, read: true }],
    checks: [
      {
        label: t("읽으면 지금 횟수가 나온다"),
        test: (r) => {
          for (const [at, want] of [[5000, "00"], [9000, "02"]] as const) {
            const got = r.heard(at, at + 900).find((x) => x.how === "read")?.hex;
            if (got !== want) return t("{at}초에 읽은 값은 0x{want}여야 하는데 {got}입니다.", { at: s(at), want, got: got ? `0x${got}` : t("비어 있음") });
          }
          return null;
        },
      },
      {
        label: t("누를 때마다 알림이 간다"),
        test: (r) => {
          const got = r.heard(5900).filter((x) => x.how === "notify").map((x) => x.hex);
          return got.join() === "01,02" ? null : t("두 번 누르는 동안 온 알림: {list}", { list: got.map((x) => `0x${x}`).join(", ") || t("없음") });
        },
      },
    ],
  },
  // ------------------------------------------------------------------ 28
  {
    id: "ch28-1",
    title: t("전원을 꺼도 남는 설정"),
    goal: t("휴대폰에서 /set?ms=100을 열면 LED가 0.1초마다 바뀌게 하세요. 바꾼 값은 전원을 껐다 켜도 남아 있어야 합니다. 숫자가 아니면 상태 코드 400으로 답하고 설정은 그대로 둡니다."),
    hints: [
      t("lib의 settings를 쓰면 짧습니다. cfg = Settings(\"/settings.json\", {\"ms\": 500})을 만들고 cfg[\"ms\"]로 읽고 cfg.update({\"ms\": 100})으로 바꿔 저장합니다."),
      t("blink 태스크는 한 바퀴 돌 때마다 설정을 다시 읽어야 합니다. 직접 만든다면 safefile의 load_json()과 save_json()도 좋습니다."),
    ],
    circuit: "button",
    code: `${WEB}led = Pin(15, Pin.OUT)\nperiod = 500\n\nasync def blink():\n    while True:\n        led.toggle()\n        await asyncio.sleep_ms(period)\n\n@app.route("GET", "/set")\ndef set_period(req):\n    global period\n    period = int(req.query["ms"])\n    return {"ms": period}\n${SERVE.replace("    while True:\n        await asyncio.sleep(10)\n", "    await blink()\n")}`,
    secrets: true,
    seconds: 16,
    script: [{ at: 5000, web: "/set?ms=100" }, { at: 7000, web: "/set?ms=abc" }, { at: 9000, restart: 500 }],
    needs: ["led15"],
    checks: [
      { label: t("설정대로 깜빡인다"), test: first(status(5000, 200), blinks("led15", 5300, 7000, 100)) },
      { label: t("숫자가 아니면 400으로 답한다"), test: first(status(7000, 400), blinks("led15", 7200, 9000, 100)) },
      { label: t("전원을 껐다 켜도 남는다"), test: blinks("led15", 13_000, 16_000, 100) },
    ],
  },
  {
    id: "ch28-2",
    title: t("새 버전이 나왔을까"),
    goal: t("PC에 있는 새 프로그램의 버전을 3초마다 확인합니다. 지금 버전 1.9.0보다 높은 버전이 있을 때만 GP15의 LED를 켜세요. 같거나 낮은 버전이면 끕니다. 1.10.0은 1.9.0보다 높은 버전입니다."),
    hints: [
      t("글자로 비교하면 \"1.10.0\"이 \"1.9.0\"보다 작습니다. 둘째 숫자의 첫 글자인 1과 9를 견주기 때문입니다."),
      t("점으로 나눠 숫자로 바꿉니다. tuple(int(x) for x in v.split(\".\"))로 만든 튜플은 앞자리부터 크기를 비교합니다."),
    ],
    circuit: "button",
    code: `${WIFI}import requests\n\nVERSION = "1.9.0"\nURL = "http://192.168.0.10:8000/manifest.json"\nled = Pin(15, Pin.OUT)\n\ndef newer(v):\n    return v > VERSION\n\nwifi.connect(SSID, PASSWORD)\nwhile True:\n    r = requests.get(URL)\n    if r.status_code == 200:    # ${t("404: 아직 올린 것이 없다")}\n        version = r.json()["version"]\n        print(version)\n        led.value(newer(version))\n    r.close()\n    time.sleep(3)\n`,
    secrets: true,
    seconds: 21,
    script: [{ at: 3000, release: "1.9.0" }, { at: 7000, release: "1.8.12" }, { at: 11_000, release: "1.10.0" }, { at: 16_000, release: "1.9.0" }],
    needs: ["led15"],
    checks: [
      { label: t("PC에 버전을 물어본다"), test: (r) => (r.raw.net.pc.some(([, x]) => x.includes("manifest.json 200")) ? null : t("PC에 온 것이 없습니다.")) },
      { label: t("높은 버전이면 켜진다"), test: during("led15", true, [[14_600, 15_900]]) },
      { label: t("같거나 낮으면 꺼져 있다"), test: during("led15", false, [[0, 10_900], [19_700, 21_000]]) },
    ],
  },
];
