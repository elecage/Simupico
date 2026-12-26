// The network: the firmware's lwIP and network module against the virtual router and the machines behind it.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { Lab } from "../host/net/lab.mjs";
import { topicMatches } from "../host/net/mqtt.mjs";
import { text } from "../host/net/packet.mjs";
import { run } from "./headless.mjs";

const WALL = Date.UTC(2026, 5, 1, 3) / 1000;
const read = (p) => fs.readFileSync(new URL(`../${p}`, import.meta.url));
const JOIN = `
import network, time, socket
w = network.WLAN(network.WLAN.IF_STA)
w.active(True)
w.connect("my-ssid", "my-password")
while not w.isconnected(): time.sleep_ms(20)
`;
const lib = {};
for (const f of fs.readdirSync(new URL("../book/lib", import.meta.url))) if (f.endsWith(".py")) lib[`/lib/${f}`] = read(`book/lib/${f}`);
lib["/lib/umqtt/simple.py"] = read("port/upstream/lib/micropython-lib/micropython/umqtt.simple/umqtt/simple.py");

/** Runs `code`; `script` is a list of [ms, function(lab)]. */
async function net(code, { seconds = 6, script = [], files = {}, lab = new Lab({ wall: WALL }), flash } = {}) {
    const r = await run({ "/main.py": code, ...files }, { seconds, lab, flash, script: script.map(([at, fn]) => ({ at, do: () => void fn(lab) })) });
    assert.equal(r.failure, undefined);
    return Object.assign(r, { lab });
}

test("joins the router and gets an address", async () => {
    const { out, lab } = await net(`${JOIN}
print(w.ipconfig("addr4"), w.status() == network.STAT_GOT_IP, -60 < w.status("rssi") < -40)
print(socket.getaddrinfo("micropython.org", 80)[0][-1][1])
try: socket.getaddrinfo("no-such-name.example", 80)
except OSError as e: print("OSError", e.args[0])`);
    assert.match(out, /\('192\.168\.0\.23', '255\.255\.255\.0'\) True True\r\n80\r\nOSError -2/);
    assert.equal(lab.net.board.ip, "192.168.0.23");
});

test("says why it cannot join, and notices when the router goes", async () => {
    const { out } = await net(`
import network, time
w = network.WLAN(network.WLAN.IF_STA)
w.active(True)
for name, key in (("my-ssid", "wrong-one"), ("nobody", "my-password"), ("my-ssid", "my-password")):
    w.connect(name, key)
    while w.status() in (1, 2): time.sleep_ms(20)
    print(w.status())
while w.isconnected(): time.sleep_ms(20)
print("lost")`, { seconds: 20, script: [[12_000, (lab) => lab.net.setRouter({ on: false })]] });
    assert.match(out, /^-3\r\n-2\r\n3\r\nlost/);
});

test("a closed port refuses, a machine that is not there times out", async () => {
    const { out } = await net(`${JOIN}
for ip in ("192.168.0.10", "192.168.0.99"):
    s = socket.socket()
    s.settimeout(2)
    try: s.connect((ip, 81))
    except OSError as e: print("OSError", e.args[0])
    s.close()`, { seconds: 9 });
    assert.match(out, /OSError 104\r\nOSError 110/);
});

test("sends and receives much without losing any", async () => {
    const { out } = await net(`${JOIN}
import hashlib, binascii
s = socket.socket()
s.connect(("192.168.0.10", 8000))
s.send(b"GET /big HTTP/1.0\\r\\n\\r\\n")
h = hashlib.sha256()
n = 0
while s.readline() != b"\\r\\n": pass
while True:
    b = s.recv(1024)
    if not b: break
    n += len(b)
    h.update(b)
print(n, binascii.hexlify(h.digest())[:8].decode())`, {
        lab: Object.assign(new Lab({ wall: WALL }), { pcFiles: new Map([["big", Uint8Array.from({ length: 60_000 }, (_, i) => i * 7 + (i >> 8))]]) }),
    });
    const { createHash } = await import("node:crypto");
    const hash = createHash("sha256").update(Uint8Array.from({ length: 60_000 }, (_, i) => i * 7 + (i >> 8))).digest("hex");
    assert.ok(out.includes(`60000 ${hash.slice(0, 8)}`), out);
});

test("TLS checks the root, the name and the date when it is told to", async () => {
    const { out } = await net(`${JOIN}
import ssl, machine
def attempt(name, root=None, year=2026):
    machine.RTC().datetime((year, 6, 1, 0, 3, 0, 0, 0))
    s = socket.socket()
    s.connect(socket.getaddrinfo("micropython.org", 443)[0][-1])
    try:
        ctx = ssl.SSLContext(ssl.PROTOCOL_TLS_CLIENT)
        if root:
            ctx.verify_mode = ssl.CERT_REQUIRED
            ctx.load_verify_locations(cadata=root)
        else:
            ctx.verify_mode = ssl.CERT_NONE
        s = ctx.wrap_socket(s, server_hostname=name)
        s.write(b"GET /x HTTP/1.0\\r\\n\\r\\n")
        print(s.readline())
    except (OSError, ValueError) as e:
        print(type(e).__name__, e)
    s.close()
ROOT, OTHER = b"\\x30ISRG Root X1", b"\\x30Some Root"
attempt("micropython.org")
attempt("micropython.org", ROOT)
attempt("example.com", ROOT)
attempt("micropython.org", ROOT, 2021)
attempt("micropython.org", OTHER)`, { seconds: 12 });
    const [open, good, name, date, root] = out.split(/[\r\n]+/);
    for (const line of [open, good]) assert.match(line, /^b'HTTP\/1\.1 404/);
    for (const line of [name, date, root]) assert.match(line, /^(OSError|ValueError) .*CERT/i);
});

test("the phone reaches the board by address and by name", async () => {
    const got = [];
    const ask = (url) => async (lab) => got.push(await lab.fetch(url));
    await net(`${JOIN}
network.hostname("deskpico")
w.active(False); w.active(True)
w.connect("my-ssid", "my-password")
while not w.isconnected(): time.sleep_ms(20)
s = socket.socket()
s.bind(("0.0.0.0", 80))
s.listen(2)
while True:
    c, a = s.accept()
    print(a[0], c.recv(500).split(b"\\r\\n")[0])
    c.send(b"HTTP/1.0 200 OK\\r\\nContent-Type: text/plain\\r\\n\\r\\n")
    c.send("-" * 3000 + "hello")
    c.close()`, { seconds: 9, script: [[5000, ask("http://192.168.0.23/a?b=1")], [6000, ask("http://deskpico.local/")], [6010, ask("http://deskpico.local/")], [7500, ask("http://192.168.0.23:81/")]] });
    assert.deepEqual(got.map((r) => r.error ?? `${r.status} ${text(r.body).slice(2995)}`), ["200 -----hello", "200 -----hello", "200 -----hello", "refused"]);
    // Nothing had to be sent again.
    assert.ok(got[0].ms < 250, `${got[0].ms} ms`);
});

test("the phone joins the board's access point with its password", async () => {
    const got = [];
    await net(`
import network, socket
ap = network.WLAN(network.WLAN.IF_AP)
ap.config(ssid="pico", key="12345678")
ap.active(True)
s = socket.socket()
s.bind(("0.0.0.0", 80))
s.listen(1)
c, a = s.accept()
c.recv(500)
c.send(b"HTTP/1.0 200 OK\\r\\n\\r\\n" + a[0].encode())
c.close()
print(len(ap.status("stations")))
while True: pass`, { seconds: 8, script: [
        [500, async (lab) => got.push(await lab.phoneJoin("wrong"))],
        [2500, async (lab) => got.push(await lab.phoneJoin("12345678"))],
        [5000, async (lab) => got.push(await lab.fetch("http://192.168.4.1/"))],
    ] });
    assert.deepEqual([...got.slice(0, 2), text(got[2].body)], ["password", null, "192.168.4.16"]);
});

test("MQTT: messages both ways, and the last will of a board that is gone", async () => {
    const code = `${JOIN}
from umqtt.simple import MQTTClient
c = MQTTClient("p", "192.168.0.50", user="pico", password="pico-password", keepalive=10)
c.set_last_will("p/state", "gone", retain=True)
c.set_callback(lambda t, m: print("got", t, m))
c.connect()
c.subscribe("p/#")
c.publish("p/state", "here", retain=True, qos=1)
while True: c.wait_msg()`;
    const { out, lab } = await net(code, { files: lib, seconds: 6, script: [[5000, (l) => l.publish("home", "p/cmd", "안녕", false)]] });
    assert.match(out, /got b'p\/state' b'here'/);
    assert.match(out, /got b'p\/cmd' b'\\xec\\x95\\x88/);
    lab.net.powerOn();
    lab.net.pass(10_000);
    assert.equal(lab.messages.at(-1).payload, "안녕");
    lab.net.pass(10_000);
    assert.deepEqual([lab.messages.at(-1).topic, lab.messages.at(-1).payload], ["p/state", "gone"]);
    const refused = async (from, to, anonymous) => {
        const l = new Lab({ wall: WALL });
        l.broker.anonymous = anonymous;
        return (await net(code.replace(from, to), { files: lib, seconds: 4, lab: l })).out;
    };
    assert.match(await refused('"pico-password"', '"no"', true), /MQTTException: 5/);
    assert.match(await refused('user="pico", password="pico-password", ', "", false), /MQTTException: 5/);
});

test("MQTT topic filters", () => {
    for (const [pattern, topic, yes] of [["a/+/c", "a/b/c", true], ["a/+", "a/b/c", false], ["a/#", "a/b/c", true], ["a/#", "a", true], ["#", "$SYS/x", false], ["a", "a/b", false]]) {
        assert.equal(topicMatches(pattern, topic), yes, `${pattern} ${topic}`);
    }
});

test("the book's update installs a version, confirms it, and takes a broken one back", async () => {
    const chapter = (f) => String(read(`book/examples/ch28_remote_management/${f}`));
    const app = chapter("release/app.py").replace("HEALTHY_S = 30", "HEALTHY_S = 3");
    const lab = new Lab({ wall: WALL });
    const parts = { files: { ...lib, "/app.py": app, "/secrets.json": read("web/board/secrets.json") }, lab };
    const update = [4500, (l) => l.fetch("http://192.168.0.23/api/update", { method: "POST", body: "{}" })];
    lab.release({ "app.py": app.replace("BLINK_MS = 500", "BLINK_MS = 200") }, "1.0.0");
    let r = await net(chapter("ch28_main.py"), { ...parts, seconds: 12, script: [update] });
    assert.match(r.out, /버전 0\.0\.0 \(ok\)[^]*OTA: 0\.0\.0 → 1\.0\.0/);
    const boot = (options = {}) => run({}, { lab, flash: r.flash(), seconds: 10, ...options });
    r = await boot();
    assert.match(r.out, /버전 1\.0\.0 \(trial\)[^]*버전 1\.0\.0 확정/);
    // Signed with another key: refused.
    lab.release({ "app.py": "" }, "1.1.0", "someone-else");
    r = await boot({ script: [{ at: 7000, do: () => update[1](lab) }] });
    assert.match(r.out, /OTA 실패/);
    lab.release({ "app.py": app.replace("def main():", "def main():\n    raise RuntimeError('broken')") }, "1.1.0");
    r = await boot({ script: [{ at: 7000, do: () => update[1](lab) }] });
    assert.match(r.end, /reboot/);
    for (let i = 0; i < 3; ++i) {
        r = await boot();
        assert.match(r.out, /버전 1\.1\.0 \(trial\)[^]*RuntimeError: broken/);
    }
    r = await boot();
    assert.match(r.out, /버전 1\.0\.0 \(rolled-back\)/);
});
