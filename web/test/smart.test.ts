// Exercises of chapters 29 to 39, 49 and 50.
import { CODE, change, tryAll, type Case } from "./answers.ts";

const NEAR = (d: string) => change("ch29-1", ['    return "정지"\n', `    return min(CENTERS, key=lambda k: sum((${d}) ** 2 for a, b, s in zip(x, CENTERS[k], SCALE)))\n`]);
const LOOP = (id: string, body: string) => `${CODE(id).split("while True:")[0]}${body}`;
const TILT = (a: string) => LOOP("ch30-1", `while True:\n    ax, ay, az, gx, gy, gz = imu.read()\n    print(${a})\n    time.sleep(0.5)\n`);
const TURN = (ms: number, dt = "time.ticks_diff(now, last) / 1000") => LOOP("ch30-2", `imu.calibrate(save=False)\nangle = 0\nlast = shown = time.ticks_ms()\nwhile True:\n    gz = imu.read()[5]\n    now = time.ticks_ms()\n    angle += gz * ${dt}\n    last = now\n    if time.ticks_diff(now, shown) >= 500:\n        shown = now\n        print(round(angle, 1))\n    time.sleep_ms(${ms})\n`);
const SMOOTH = (n: number) => LOOP("ch31-1", `from filters import MovingAverage\nf = MovingAverage(${n})\ni = 0\nwhile True:\n    v = f.update(imu.read()[0])\n    i += 1\n    if i % 10 == 0:\n        print(round(v, 3))\n    time.sleep_ms(10)\n`);
const RATE = (up: string, down: string) => change("ch31-2", ["count = 0\nstart", "count = 0\nlow = False\nstart"], ["    if time.ticks_diff(time", `    if low and ax > ${up}:\n        count += 1\n        low = False\n    elif ax < ${down}:\n        low = True\n    if time.ticks_diff(time`]);
const SHAKES = (quiet: number) => LOOP("ch32-1", `count = 0\nlast = None\nwhile True:\n    now = time.ticks_ms()\n    if abs(imu.read()[0]) > 0.5:\n        if last is None:\n            count += 1\n            print(count)\n        last = now\n    elif last is not None and time.ticks_diff(now, last) > ${quiet}:\n        last = None\n    time.sleep_ms(10)\n`);
const AXIS = (size: string) => LOOP("ch32-2", `def size(v):\n    return ${size}\nbusy = False\nwhile True:\n    xs = []\n    zs = []\n    for _ in range(50):\n        a = imu.read()\n        xs.append(a[0])\n        zs.append(a[2])\n        time.sleep_ms(10)\n    x, z = size(xs), size(zs)\n    if max(x, z) < 0.4:\n        busy = False\n    elif not busy:\n        busy = True\n        print("좌우" if x > z else "상하")\n`);
const XOR = (h2: string, out: string) => change("ch33-1", ["H1 = (0, 0), 0", "H1 = (1, 1), -0.5"], ["H2 = (0, 0), 0", `H2 = ${h2}`], ["OUT = (0, 0), 0", `OUT = ${out}`]);
const FORCE = (body: string) => LOOP("ch33-2", `import math\non = False\nwhile True:\n${body}`);
const RMS = "    v = []\n    for _ in range(100):\n        v.append(emg.read_u16() >> 4)\n        time.sleep_ms(1)\n    m = sum(v) / 100\n    size = math.sqrt(sum((x - m) ** 2 for x in v) / 100)\n";
const NORMAL = (learn: string) => LOOP("ch34-1", "").replace("    time.sleep(0.5)\n    return 0\n", "    v = []\n    for _ in range(50):\n        v.append(imu.read()[2])\n        time.sleep_ms(10)\n    m = sum(v) / 50\n    return math.sqrt(sum((x - m) ** 2 for x in v) / 50)\n").replace("normal = 0.02\n", learn) + "while True:\n    led.value(shaking() > normal * 2)\n";
const VOTES = (n: number) => LOOP("ch34-2", `recent = []\nwhile True:\n    recent.append(float(input()) > LIMIT)\n    if len(recent) > ${n}:\n        recent.pop(0)\n    print("이상" if sum(recent) >= 3 else "정상")\n`);
const POSES = (plus: string) => LOOP("ch35-1", `was = 1\nshown = time.ticks_ms()\nwhile True:\n    b = button.value()\n    if was and not b:\n        poses.append(tilt())\n        time.sleep_ms(20)\n    was = b\n    if poses and time.ticks_diff(time.ticks_ms(), shown) >= 500:\n        shown = time.ticks_ms()\n        now = tilt()\n        print(min(range(len(poses)), key=lambda i: abs(poses[i] - now))${plus})\n    time.sleep_ms(10)\n`);
const ZERO = (load: string) => LOOP("ch35-2", `from safefile import load_json, save_json\n${load}while True:\n    if not button.value():\n        zero = tilt()\n        save_json("/zero.json", zero)\n    print(round(tilt() - zero, 1))\n    time.sleep(0.5)\n`);
const TOOLS = (rest: string) => change("ch36-1", ["    return []\n", '    return [{"name": "light", "description": "turns the desk lamp on or off; args: on (true/false)"}]\n'], ['    print(body)\n    return {"ok": True}\n', rest]);
const LIGHT = '    led.value(body["args"]["on"])\n    return {"ok": True}\n';
const SAFE = (token: string, check: string) => change("ch36-2", ['    deg = req.json()["deg"]\n', `${token}    deg = req.json()["deg"]\n${check}`]);
const TOKEN = '    if req.headers.get("x-token") != TOOL_TOKEN:\n        return 401, "txt", "token"\n';
const RANGE = '    if not isinstance(deg, (int, float)) or not 0 <= deg <= 180:\n        return 400, "txt", "0-180"\n';
const RULE = "class Rule:\n    def __init__(self):\n        self.alarm = False\n\n    def update(self, t):\n        if t >= 30:\n            self.alarm = True\n        elif t <= 28:\n            self.alarm = False\n        return self.alarm\n";
const RULED = 'from rule import Rule\n\nrule = Rule()\nwhile True:\n    print("경보" if rule.update(float(input())) else "정상")\n';
const MIDDLE = (body: string, tests = "assert middle([5, 1, 9]) == 5\nassert middle([4, 8, 6, 2]) == 5\n") => change("ch37-2", ["    return v[len(v) // 2]\n", body], ["assert middle([1, 2, 3]) == 2\n", `assert middle([1, 2, 3]) == 2\n${tests}`]);
const FAST = change("ch38-1", ["def energy():\n    global total\n    total = 0\n    for i in range(len(data)):\n        total = total + data[i] * data[i]\n", "def energy(v):\n    s = 0\n    for x in v:\n        s += x * x\n    return s\n"], ["    energy()\n", "    total = energy(data)\n"]);
const REUSE = change("ch38-2", ["def make(n):\n    frame = bytearray(512)\n", "def make(n, frame):\n"], ["gc.collect()\n", "frame = bytearray(512)\ngc.collect()\n"], ["make(n))", "make(n, frame))"]);
const REMEMBER = (forget: string) => LOOP("ch39-2", `try:\n    with open("/error.txt") as f:\n        print("지난 오류:", f.read())\n${forget}except OSError:\n    pass\ntry:\n    while True:\n        work()\n        led.toggle()\n        time.sleep(0.1)\nexcept Exception as e:\n    with open("/error.txt", "w") as f:\n        f.write(type(e).__name__)\n    machine.reset()\n`);
const RAMP = (body: string) => change("ch50-1", ["throttle(20)\ntime.sleep(4)\nthrottle(0)\n", body]);
const WAIT = "while knob() > 5:\n    time.sleep_ms(50)\n";

const CASES: Record<string, Case> = {
  "ch29-1": { right: [[NEAR("(a - b) / s")]], wrong: [[NEAR("a - b"), /^두 값을 고르게 견준다: "0.95 130"을.*걷기/]] },
  "ch29-2": {
    right: [[change("ch29-2", ["    return 0\n", "    return sum(a * b + b for a, b in zip(sizes, sizes[1:]))\n"])]],
    wrong: [[change("ch29-2", ["    return 0\n", "    return sum(a * b for a, b in zip(sizes, sizes[1:]))\n"]), /9가 나와야 하는데 6이/]],
  },
  "ch30-1": { right: [[TILT("math.degrees(math.atan2(ay, az))")]], wrong: [[TILT("math.atan2(ay, az)"), /30인데 0\.5/], [TILT("math.degrees(math.atan2(ax, az))"), /맞는 값은 30/]] },
  "ch30-2": { right: [[TURN(10)]], wrong: [[TURN(10, "0.001"), /맞는 값은 90인데/], [TURN(10, "0.5"), /맞는 값은 90인데/]] },
  "ch31-1": { right: [[SMOOTH(25)]], wrong: [[SMOOTH(4), /^떨림이 보이지 않는다/], [SMOOTH(200), /^기울이면 1초 안에/]] },
  "ch31-2": { right: [[RATE("0.1", "-0.1")]], wrong: [[RATE("0.02", "0.02"), /^가만히 두면 0/]] },
  "ch32-1": { right: [[SHAKES(400)]], wrong: [[SHAKES(20), /나온 숫자: 1, 2, 3, 4/]] },
  "ch32-2": { right: [[AXIS("max(v) - min(v)")]], wrong: [[AXIS("max(abs(a) for a in v)"), /나온 것: 상하/]] },
  "ch33-1": { right: [[XOR("(1, 1), -1.5", "(1, -2), -0.5")], [XOR("(-1, -1), 1.5", "(1, 1), -1.5")]], wrong: [[XOR("(1, 1), -1.5", "(1, 1), -0.5"), /^서로 같으면 0이다: "1 1"을/]] },
  "ch33-2": {
    right: [[FORCE(`${RMS}    if not on and size > 100:\n        on = True\n        print("힘")\n    elif on and size < 50:\n        on = False\n        print("쉼")\n`)]],
    wrong: [[FORCE('    now = abs((emg.read_u16() >> 4) - 2048) > 100\n    if now != on:\n        on = now\n        print("힘" if on else "쉼")\n    time.sleep_ms(5)\n'), /나온 것: 힘, 쉼, 힘, 쉼, 힘/]],
  },
  "ch34-1": { right: [[NORMAL("normal = sum(shaking() for _ in range(10)) / 10\n")]], wrong: [[NORMAL("normal = 0.02\n"), /^평소에는 꺼져 있다/], [NORMAL("normal = 0.3\n"), /^심하게 떨면 켜진다/]] },
  "ch34-2": { right: [[VOTES(5)]], wrong: [[VOTES(9), /^오래된 점수는 잊는다/], [CODE("ch34-2"), /^한두 번 튀는/]] },
  "ch35-1": { right: [[POSES(" + 1")]], wrong: [[POSES(""), /맞는 값은 2인데 1이/]] },
  "ch35-2": { right: [[ZERO('zero = load_json("/zero.json", 0)\n')]], wrong: [[ZERO("zero = 0\n"), /^전원을 껐다 켜도 남는다/]] },
  "ch36-1": {
    right: [[TOOLS(`    if body["name"] != "light":\n        return {"error": "no such tool"}\n${LIGHT}`)]],
    wrong: [[TOOLS(LIGHT), /^모르는 도구는 오류로 답한다/], [TOOLS('    if body["name"] != "light":\n        return {"error": "no such tool"}\n    led.on()\n    return {"ok": True}\n'), /^호출하면 LED가/]],
  },
  "ch36-2": {
    right: [[SAFE(TOKEN, RANGE)]],
    wrong: [[SAFE("", RANGE), /토큰이 없으면 401로 막는다: /], [SAFE(TOKEN, "    deg = max(0, min(180, deg))\n"), /^이상한 각도는.*400이 와야 하는데 200이/]],
  },
  "ch37-1": {
    right: [[{ "main.py": RULED, "rule.py": RULE }]],
    wrong: [[{ "main.py": RULED, "rule.py": RULE.replace("t <= 28", "t < 30") }, /"29"를 넣으면 경보가/], [`${RULE}\n${RULED.replace("from rule import Rule\n", "")}`, /^판단을 rule\.py에서/], [RULED, /ImportError/]],
  },
  "ch37-2": {
    right: [[MIDDLE("    v = sorted(v)\n    n = len(v)\n    if n % 2:\n        return v[n // 2]\n    return (v[n // 2 - 1] + v[n // 2]) / 2\n")]],
    wrong: [[MIDDLE("    return sorted(v)[len(v) // 2]\n", ""), /^짝수 개여도 맞다[^]*assert가 세 줄/]],
  },
  "ch38-1": { right: [[FAST]], wrong: [[CODE("ch38-1"), /초 걸렸습니다/], [FAST.replace("x * x", "x"), /^답이 같다/]] },
  "ch38-2": { right: [[REUSE]], wrong: [[CODE("ch38-2"), /바이트 늘었습니다/]] },
  "ch39-1": { right: [[change("ch39-1", ["PULL_DOWN", "PULL_UP"], ["        was = now\n", "    was = now\n"])]], wrong: [[change("ch39-1", ["PULL_DOWN", "PULL_UP"]), /^누를 때마다 바뀐다: 3\.6/]] },
  "ch39-2": { right: [[REMEMBER('    import os\n    os.remove("/error.txt")\n')]], wrong: [[REMEMBER(""), /지난번에 지웠어야/], [CODE("ch39-2"), /ZeroDivisionError: /]] },
  "ch49-1": { right: [[change("ch49-1", ["n % 6", "-n % 6"])]], wrong: [[change("ch49-1", ["n % 6", "-n % 6"], ["range(36)", "range(12)"]), /돈 각도는/]] },
  "ch49-2": { right: [[change("ch49-2", ["range(12)", "range(49)"])]], wrong: [[change("ch49-2", ["range(12)", "range(84)"]), /돈 각도는/]] },
  "ch50-1": {
    right: [[RAMP("throttle(0)\ntime.sleep(3)\nfor p in range(1, 21):\n    throttle(p)\n    time.sleep(0.1)\ntime.sleep(2)\nthrottle(0)\n")]],
    wrong: [[RAMP("throttle(0)\ntime.sleep(3)\nthrottle(20)\ntime.sleep(4)\nthrottle(0)\n"), /^천천히 빨라진다: 3\.8/]],
  },
  "ch50-2": { right: [[change("ch50-2", ["time.sleep(3)\n", `time.sleep(3)\n${WAIT}`])]], wrong: [[CODE("ch50-2"), /^손잡이를 내리기 전에는/]] },
};
tryAll(CASES);
