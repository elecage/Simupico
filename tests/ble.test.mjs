// Bluetooth: the firmware's bluetooth module and aioble against the virtual phone and receiver.
import assert from "node:assert/strict";
import fs from "node:fs";
import test from "node:test";
import { parseAdv, parseBthome } from "../host/net/ble.mjs";
import { Lab } from "../host/net/lab.mjs";
import { text, utf8 } from "../host/net/packet.mjs";
import { run } from "./headless.mjs";

const book = (f) => fs.readFileSync(new URL(`../book/examples/ch27_ble/${f}`, import.meta.url), "utf8");

/** Runs `code`; `script` is a list of [ms, function(ble)]; `got` lists what the phone received. */
async function ble(code, { seconds = 8, script = [] } = {}) {
    const lab = new Lab({ wall: Date.UTC(2026, 5, 1, 3) / 1000 });
    const { bluetooth } = lab.net;
    const got = [];
    bluetooth.onReceive = (handle, value, how) => got.push({ at: lab.net.now, handle, value, how });
    const r = await run({ "/main.py": code }, { seconds, lab, script: script.map(([at, fn]) => ({ at, do: () => void fn(bluetooth) })) });
    assert.equal(r.failure, undefined);
    assert.doesNotMatch(r.out, /Unhandled/);
    return { ...r, lab, got, bluetooth, view: () => bluetooth.snapshot() };
}

const connect = [
    [1500, (b) => b.scan(true)],
    [2500, (b) => b.connect(b.snapshot().found.find((d) => d.connectable).addr)],
];
const char = (b, uuid) => b.conn.services.flatMap((s) => s.chars).find((c) => c.uuid.startsWith(uuid)).handle;

test("the phone finds the thermometer, connects and is told the temperature", async () => {
    let found, services;
    const { out, got } = await ble(book("ch27_temp_sensor.py"), {
        seconds: 14,
        script: [
            ...connect,
            [2450, (b) => (found = b.snapshot().found)],
            [4000, (b) => ((services = b.snapshot().conn.services), b.read(char(b, "2a6e")))],
            [5000, (b) => b.subscribe(char(b, "2a6e"), true)],
            [10_000, (b) => b.disconnect()],
        ],
    });
    const own = found.find((d) => d.name === "pico-temp");
    assert.equal(own.addr, "2C:CF:67:23:50:03");
    assert.equal(own.intervalMs, 250);
    assert.deepEqual(parseAdv(own.data).map((a) => a.type), [1, 3, 9, 0x19]);
    assert.ok(found.some((d) => d.name === "Soundbar" && !d.connectable));
    assert.deepEqual(services.map((s) => s.uuid), ["1800", "1801", "181a"]);
    assert.equal(services[2].chars[0].handle, 9);
    assert.equal(got[0].how, "read");
    const notified = got.filter((g) => g.how === "notify");
    assert.ok(notified.length >= 2 && notified.length <= 3, `${notified.length}`);
    for (const g of got) {
        const t = (g.value[0] | (g.value[1] << 8)) / 100;
        assert.ok(t > 15 && t < 40, `${t}`);
    }
    assert.match(out, /광고 중: pico-temp[^]*연결됨: Device\(ADDR_RANDOM, [0-9a-f:]{17}, CONNECTED\)[^]*연결 끊김\r\n광고 중: pico-temp/);
});

test("the UART service takes commands and answers", async () => {
    const send = (b, s) => b.write(char(b, "6e400002"), utf8(s));
    const { out, got } = await ble(book("ch27_uart.py"), {
        script: [
            ...connect,
            [4000, (b) => b.subscribe(char(b, "6e400003"), true)],
            [5000, (b) => send(b, "led on")],
            // Two at once: capture=True loses neither.
            [6000, (b) => (send(b, "temp"), send(b, "led off"))],
        ],
    });
    assert.deepEqual(got.map((g) => text(g.value).replace(/[\d.]+/, "#")), ["LED 켜짐", "온도 #C", "LED 꺼짐"]);
    assert.match(out, /> b'led on' < LED 켜짐/);
});

test("Home Assistant takes the temperature from the advertisement", async () => {
    let first;
    const { bluetooth, view } = await ble(book("ch27_bthome.py"), {
        seconds: 12, script: [[2000, (b) => ((first = b.snapshot().bthome[0]), b.add(first.addr), b.scan(true))]],
    });
    assert.equal(first.name, "pico-bthome");
    assert.equal(first.packet, 0);
    assert.equal(first.added, false);
    const [d] = view().bthome;
    assert.equal(d.packet, 1);
    assert.equal(d.added, true);
    assert.equal(d.values[0].name, "temperature");
    assert.match(d.values[0].state, /^\d\d\.\d\d$/);
    const own = view().found.find((x) => x.name === "pico-bthome");
    assert.equal(own.connectable, false);
    // There is nothing to connect to.
    bluetooth.connect(own.addr);
    bluetooth.net.pass(6000);
    assert.equal(bluetooth.ended, "gone");
});

test("BTHome: known objects in order, an unknown one ends it, encryption is refused", () => {
    const hex = (s) => Uint8Array.from(s.split(" "), (x) => parseInt(x, 16));
    // The example of the format's documentation: 25.06 °C, 50.55 %.
    assert.deepEqual(parseBthome(hex("40 02 ca 09 03 bf 13")).values.map((v) => `${v.name} ${v.state}`), ["temperature 25.06", "humidity 50.55"]);
    assert.equal(parseBthome(hex("40 00 07 02 9c ff")).values[0].state, "-1.00");
    assert.deepEqual(parseBthome(hex("40 ee 01 02 ca 09")).values, []);
    assert.equal(parseBthome(hex("41 02 ca 09")), null);
});

const LOW = `
import bluetooth, struct, time
ble = bluetooth.BLE()
events = []
def irq(event, data):
    if event == 3: events.append((event, data[0], data[1], ble.gatts_read(data[1])))
    elif event == 4: ble.gatts_write(data[1], b"fresh"); events.append((event,) + tuple(data))
    elif event in (1, 2): events.append((event, data[0]))
    else: events.append((event,) + tuple(data))
ble.irq(irq)
ble.active(True)
print(ble.config("mac"), ble.config("mtu"), ble.config("gap_name"))
((a, b, c),) = ble.gatts_register_services(((bluetooth.UUID(0x1815), (
    (bluetooth.UUID(0x2A56), bluetooth.FLAG_READ | bluetooth.FLAG_WRITE | bluetooth.FLAG_NOTIFY),
    (bluetooth.UUID(0x2A58), bluetooth.FLAG_INDICATE),
    (bluetooth.UUID(0x2A57), bluetooth.FLAG_WRITE)),),))
print(a, b, c)
ble.gap_advertise(100_000, adv_data=b"\\x02\\x01\\x06\\x05\\x09test")
`;

test("the bluetooth module by itself: events, MTU, indications, limits", async () => {
    let mtu, long;
    const { out, got, view } = await ble(`${LOW}
time.sleep(5)
ble.gatts_notify(64, a, b"n" * 40)
ble.gatts_indicate(64, b, b"i")
time.sleep(1)
print(events)
ble.gap_disconnect(64)
time.sleep(1)
print(events[-1])
try: ble.gatts_notify(64, a)
except OSError as e: print("OSError", e.args[0])
try: ble.gap_connect(0, bytes(6))
except NotImplementedError as e: print(e)
ble.active(False)
try: ble.gap_advertise(100_000)
except OSError as e: print("OSError", e.args[0])`, {
        seconds: 12,
        script: [
            ...connect,
            [3500, (b) => b.read(9)],
            [3700, (b) => b.subscribe(9, true)],
            [3800, (b) => b.subscribe(12, true)],
            [4000, async (b) => (long = b.write(15, new Uint8Array(30)))],
            [4200, (b) => b.requestMtu()],
            [4600, (b) => ((mtu = b.conn.mtu), b.write(15, new Uint8Array(30)))],
        ],
    });
    assert.match(out, /^\(0, b',\\xcfg#P\\x03'\) 1017 b'MPY BTSTACK'\r\n9 12 15\r\n/);
    // 30 bytes do not fit before the MTU grows; the characteristic keeps 20 of them.
    assert.equal(await long, null);
    assert.equal(mtu, 517);
    assert.ok(out.includes(`[(1, 64), (4, 64, 9), (21, 64, 517), (3, 64, 15, b'${"\\x00".repeat(20)}'), (20, 64, 12, 0)]`), out);
    assert.equal(text(got.find((g) => g.how === "read").value), "fresh");
    assert.equal(got.find((g) => g.how === "notify").value.length, 40);
    assert.equal(got.find((g) => g.how === "indicate").handle, 12);
    assert.match(out, /\(2, 64\)\r\nOSError 22\r\nnot simulated: connecting to another device\r\nOSError 19/);
    assert.equal(view().ended, "closed");
    assert.equal(view().on, false);
});

test("the board advertises again after a disconnect, and scans", async () => {
    const seen = [];
    const { out } = await ble(`${LOW}
time.sleep(5)
events.clear()
ble.gap_scan(2000, 30_000, 30_000)
time.sleep(3)
print(len([e for e in events if e[0] == 5]) > 5, events[-1], {(e[1], e[3]) for e in events if e[0] == 5})`, {
        seconds: 12,
        script: [
            ...connect,
            [3500, (b) => (seen.push(b.snapshot().conn.state), b.disconnect())],
            [3700, (b) => b.scan(true)],
            [4500, (b) => (seen.push(b.snapshot().found.some((d) => d.name === "test")), b.scan(false))],
        ],
    });
    assert.deepEqual(seen, ["open", true]);
    assert.match(out, /True \(6,\) \{\(0, 3\)\}/);
});

test("a reset cuts the phone off after a while", async () => {
    const { end, bluetooth, lab } = await ble(`${LOW}
time.sleep(4)
import machine
machine.reset()`, { script: connect });
    assert.match(end, /reboot/);
    lab.net.powerOn();
    assert.ok(bluetooth.conn);
    lab.net.pass(5500);
    assert.equal(bluetooth.conn, null);
    assert.equal(bluetooth.ended, "gone");
});

test("a board that starts again is heard while the phone still believes in the old connection", async () => {
    const lab = new Lab({ wall: Date.UTC(2026, 5, 1, 3) / 1000 });
    const { bluetooth } = lab.net;
    await run({ "/main.py": LOW }, { seconds: 4, lab, script: connect.map(([at, fn]) => ({ at, do: () => void fn(bluetooth) })) });
    await run({ "/main.py": book("ch27_bthome.py") }, { seconds: 2, lab });
    assert.equal(bluetooth.conn.state, "open");
    assert.equal(bluetooth.snapshot().bthome.length, 1);
});
