// Bluetooth Low Energy around the board: the phone with an app like nRF
// Connect, Home Assistant's receiver for BTHome, and what neighbours
// broadcast. port/ble.c is the board's side; the numbers of the messages are
// listed in port/simhost.h.
//
// UUIDs are texts: "181a" or the 128-bit form with dashes, in lower case.
import { concat, text } from "./packet.mjs";

const BOARD = {
    ON: 0, OFF: 1, ADVERTISE: 2, ADVERTISE_STOP: 3, SERVICES: 4, VALUE: 5,
    WRITTEN: 6, NOTIFY: 7, DROP: 8, SCAN: 9, SCAN_STOP: 10, SET_MTU: 11, ASK_MTU: 12,
};
const AIR = { CONNECTED: 0, DISCONNECTED: 1, MTU: 2, READ: 3, WRITE: 4, INDICATED: 5, SCANNED: 6, SCAN_END: 7 };
/** The kind of a message for the board's radio: SIM_NET_BLE. */
const RX_BLE = 6;

export const PROP = { READ: 2, WRITE_NO_RESPONSE: 4, WRITE: 8, NOTIFY: 16, INDICATE: 32 };

// Estimates in ms. A phone meets a connected device every 45 ms.
const INTERVAL_MS = 45;
const CONNECT_MS = 120;
const DISCOVER_MS = 450;
/** The phone notices this late that a device is gone without a word. */
const SUPERVISION_MS = 5000;
const REFRESH_MS = 1000;
const PHONE_MTU = 517;
/** Messages of a connection kept for the page. */
const KEEP = 200;
const MIN_ADV_MS = 20;
const MAX_ADV_MS = 10_240;

const hex2 = (b) => b.toString(16).padStart(2, "0");
const addressText = (b) => Array.from(b, (x) => hex2(x).toUpperCase()).join(":");
const u16 = (b, i = 0) => b[i] | (b[i + 1] << 8);

/** From the bytes on the air, least significant first. */
export function uuidText(b) {
    const s = Array.from(b).reverse().map(hex2).join("");
    return s.length === 32 ? s.replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, "$1-$2-$3-$4-$5") : s;
}

/** The structures of advertising data: `[{type, data}]`; ends at the first broken one. */
export function parseAdv(bytes) {
    const out = [];
    for (let i = 0; i < bytes.length && bytes[i]; i += bytes[i] + 1) {
        if (i + 1 + bytes[i] > bytes.length) break;
        out.push({ type: bytes[i + 1], data: bytes.slice(i + 2, i + 1 + bytes[i]) });
    }
    return out;
}

const nameIn = (ads) => {
    const ad = ads.find((a) => a.type === 9) ?? ads.find((a) => a.type === 8);
    return ad ? text(ad.data) : "";
};

/* BTHome v2 (bthome.io), without encryption ------------------------------------- */

/** Object id: [name, bytes, signed, factor, unit]; a factor of 0 is on or off. */
const BTHOME = {
    0x01: ["battery", 1, 0, 1, "%"], 0x02: ["temperature", 2, 1, 0.01, "°C"], 0x03: ["humidity", 2, 0, 0.01, "%"],
    0x04: ["pressure", 3, 0, 0.01, "hPa"], 0x05: ["illuminance", 3, 0, 0.01, "lx"], 0x06: ["mass", 2, 0, 0.01, "kg"],
    0x08: ["dewpoint", 2, 1, 0.01, "°C"], 0x09: ["count", 1, 0, 1, ""], 0x0a: ["energy", 3, 0, 0.001, "kWh"],
    0x0b: ["power", 3, 0, 0.01, "W"], 0x0c: ["voltage", 2, 0, 0.001, "V"], 0x0d: ["pm2.5", 2, 0, 1, "µg/m³"],
    0x0e: ["pm10", 2, 0, 1, "µg/m³"], 0x0f: ["generic", 1, 0, 0, ""], 0x10: ["power", 1, 0, 0, ""],
    0x11: ["opening", 1, 0, 0, ""], 0x12: ["co2", 2, 0, 1, "ppm"], 0x13: ["tvoc", 2, 0, 1, "µg/m³"],
    0x14: ["moisture", 2, 0, 0.01, "%"], 0x15: ["battery low", 1, 0, 0, ""], 0x1a: ["door", 1, 0, 0, ""],
    0x20: ["moisture", 1, 0, 0, ""], 0x21: ["motion", 1, 0, 0, ""], 0x23: ["occupancy", 1, 0, 0, ""],
    0x2d: ["window", 1, 0, 0, ""], 0x2e: ["humidity", 1, 0, 1, "%"], 0x2f: ["moisture", 1, 0, 1, "%"],
    0x3f: ["rotation", 2, 1, 0.1, "°"], 0x40: ["distance", 2, 0, 1, "mm"], 0x43: ["current", 2, 0, 0.001, "A"],
    0x45: ["temperature", 2, 1, 0.1, "°C"], 0x4a: ["voltage", 2, 0, 0.1, "V"],
};

/**
 * What a BTHome receiver makes of service data (after its UUID): `{packet, values}`,
 * null if it is not for it. What follows an object it does not know is lost.
 */
export function parseBthome(data) {
    // Version 2 in the upper three bits; bit 0 is encryption.
    if (!data.length || data[0] >> 5 !== 2 || data[0] & 1) return null;
    const values = [];
    let packet = null;
    for (let i = 1; i < data.length;) {
        const id = data[i++];
        if (id === 0) {
            packet = data[i++] ?? null;
            continue;
        }
        const [name, size, signed, factor, unit] = BTHOME[id] ?? [];
        if (!name || i + size > data.length) break;
        let raw = 0;
        for (let k = 0; k < size; ++k) raw += data[i + k] * 2 ** (8 * k);
        if (signed && raw >= 2 ** (8 * size - 1)) raw -= 2 ** (8 * size);
        i += size;
        const digits = factor >= 1 ? 0 : Math.round(-Math.log10(factor));
        values.push({ name, unit, state: factor ? (raw * factor).toFixed(digits) : raw ? "ON" : "OFF", binary: !factor });
    }
    return { packet, values };
}

/* ------------------------------------------------------------------------------ */

const ad = (type, ...bytes) => [bytes.length + 1, type, ...bytes];
const chars = (s) => [...s].map((c) => c.charCodeAt(0));

/** What else is on the air in a block of flats. None of it can be connected to. */
const NEIGHBOURS = [
    { addr: "5C:C1:D7:10:42:9B", rssi: -74, intervalMs: 160, data: [...ad(1, 6), ...ad(9, ...chars("Soundbar"))] },
    { addr: "E8:9F:6D:3A:07:51", rssi: -83, intervalMs: 1000, data: [...ad(1, 6), ...ad(0xff, 0xff, 0xff, 0x01, 0x64, 0x3c)] },
].map((n) => ({ ...n, data: Uint8Array.from(n.data), rsp: new Uint8Array(0) }));

export class Ble {
    onChange = () => {};

    /** The board's radio is on, its address as a text. */
    on = false;
    #type = 0;
    #addr = "";
    /** What the board advertises: `{connectable, intervalMs, data, rsp, since}`; the program has not stopped it. */
    #adv = null;
    #data = new Uint8Array(0);
    #rsp = new Uint8Array(0);
    #table = [];

    /** The phone's app. */
    scanning = false;
    /** What the scan found, by address. */
    #found = new Map();
    /** `{state: "connecting" | "open", addr, name, mtu, services}` or null. */
    conn = null;
    /** Why the last connection ended or did not come about: "gone", "closed" or null. */
    ended = null;
    /** Reads and writes under way: `{handle, kind, done}` in the order of asking. */
    #asked = [];
    #slot = 0;
    #drop;

    /** BTHome devices Home Assistant has heard: `{addr, name, added, packet, values, at}`. */
    #bthome = new Map();
    #hearing;

    #scan = null;
    #looking;

    /** `send(bytes)` hands a message to the board's radio. */
    constructor(net, send) {
        this.net = net;
        this.send = (kind, ...parts) => send(RX_BLE, concat([kind], ...parts));
        // A phone's address changes from day to day.
        this.phone = Uint8Array.from([0x40 | net.random(64), ...Array.from({ length: 5 }, () => net.random(256))]);
    }

    /* The board --------------------------------------------------------------- */

    /** What port/ble.c tells. */
    board(what, data) {
        switch (what) {
            case BOARD.ON:
                this.on = true;
                this.#type = data[0];
                this.#addr = addressText(data.subarray(1, 7));
                break;
            case BOARD.OFF:
                if (this.#joined) this.#cut("closed");
                this.#silence();
                break;
            case BOARD.ADVERTISE:
                this.#advertise(data);
                break;
            case BOARD.ADVERTISE_STOP:
                this.#adv = null;
                break;
            case BOARD.SERVICES:
                this.#table = this.#parse(data);
                break;
            case BOARD.VALUE:
                return this.#answer("read", u16(data, 1), data.slice(3));
            case BOARD.WRITTEN:
                return this.#answer("write", u16(data, 1), true);
            case BOARD.NOTIFY:
                return this.#notified(data[0], u16(data, 1), data.slice(3));
            case BOARD.DROP:
                if (this.conn) this.#soon(() => this.#closed("closed"));
                return;
            case BOARD.SCAN:
                return this.#boardScan(new Int32Array(data.slice().buffer));
            case BOARD.SCAN_STOP:
                this.#stopScan();
                return;
            case BOARD.SET_MTU:
                if (this.conn) this.conn.mtu = u16(data);
                break;
            case BOARD.ASK_MTU:
                this.requestMtu();
                return;
        }
        this.onChange();
    }

    /** The board lost its power or was reset, without a word to anybody. */
    powerOff() {
        if (!this.on) return;
        this.#silence();
        if (this.conn?.linked) this.#drop ??= this.net.after(SUPERVISION_MS, () => this.#cut("gone"));
        this.onChange();
    }

    #silence() {
        this.on = false;
        this.#adv = null;
        this.#data = this.#rsp = new Uint8Array(0);
        this.#table = [];
        this.#stopScan();
        this.net.cancel(this.#hearing);
    }

    #advertise(d) {
        const interval = (d[1] | (d[2] << 8) | (d[3] << 16) | (d[4] << 24)) / 1000;
        let at = 7;
        if (d[5] !== 255) this.#data = d.slice(at, (at += d[5]));
        if (d[6] !== 255) this.#rsp = d.slice(at, at + d[6]);
        this.#adv = {
            connectable: d[0] === 1, intervalMs: Math.min(MAX_ADV_MS, Math.max(MIN_ADV_MS, interval)),
            data: this.#data, rsp: this.#rsp, since: this.net.now,
        };
        // The first packet leaves within some ms. Replaced before that, nobody hears it.
        this.net.cancel(this.#hearing);
        this.#hearing = this.net.after(2 + this.net.random(8), () => this.#heard());
    }

    /** On the air now? One connection is all the board's stack allows, and it is silent meanwhile. */
    get #sending() {
        return this.on && !this.#joined ? this.#adv : null;
    }

    /** The board, too, knows of the connection: it was not reset since. */
    get #joined() {
        return this.on && !!this.conn?.linked && !this.#drop;
    }

    #parse(d) {
        const out = [];
        for (let i = 0; i < d.length; i += 6 + d[i + 5]) {
            const a = { handle: u16(d, i + 1), props: d[i + 3], uuid: uuidText(d.subarray(i + 6, i + 6 + d[i + 5])) };
            if (d[i] === 0) out.push({ ...a, chars: [] });
            else if (d[i] === 1) out.at(-1).chars.push({ ...a, descs: [] });
            else out.at(-1).chars.at(-1).descs.push(a);
        }
        return out;
    }

    /* The board looks around ----------------------------------------------------- */

    #boardScan([duration, interval, window]) {
        this.#stopScan();
        const scan = (this.#scan = { timers: new Map() });
        const share = interval > 0 ? Math.min(1, window / interval) : 1;
        for (const n of NEIGHBOURS) {
            const hear = () => {
                const rssi = n.rssi + this.net.random(7) - 3;
                // 3: cannot be connected to.
                if (this.net.random(1000) < share * 1000) {
                    this.send(AIR.SCANNED, [0], n.addr.split(":").map((x) => parseInt(x, 16)), [3, rssi & 255], n.data);
                }
                scan.timers.set(n, this.net.after(n.intervalMs + this.net.random(10), hear));
            };
            scan.timers.set(n, this.net.after(this.net.random(n.intervalMs), hear));
        }
        if (duration > 0) {
            scan.timers.set("end", this.net.after(duration, () => {
                this.#stopScan();
                this.send(AIR.SCAN_END);
            }));
        }
    }

    #stopScan() {
        for (const timer of this.#scan?.timers.values() ?? []) this.net.cancel(timer);
        this.#scan = null;
    }

    /* The phone's app -------------------------------------------------------------- */

    /** Everything the app would show of what is on the air now. */
    #around() {
        const own = this.#sending;
        return [...(own ? [{ ...own, addr: this.#addr, random: this.#type === 1, rssi: -52 }] : []), ...NEIGHBOURS];
    }

    #look() {
        if (!this.scanning) return;
        const { now } = this.net;
        for (const d of this.#around()) {
            // Longer intervals are heard of later.
            const old = this.#found.get(d.addr);
            const last = d.since === undefined ? now - this.net.random(d.intervalMs) : now - ((now - d.since) % d.intervalMs);
            if (d.since !== undefined && now - d.since < 10) continue;
            this.#found.set(d.addr, {
                addr: d.addr, random: !!d.random, connectable: !!d.connectable, intervalMs: d.intervalMs,
                rssi: d.rssi + this.net.random(7) - 3, last, data: d.data, rsp: d.rsp,
                // Phones remember a name they have once heard.
                name: nameIn([...parseAdv(d.data), ...parseAdv(d.rsp)]) || old?.name || "",
            });
        }
        this.onChange();
    }

    scan(on) {
        if (on === this.scanning) return;
        this.scanning = on;
        if (!on) return this.onChange();
        this.#found.clear();
        this.ended = null;
        const again = () => {
            if (!this.scanning) return;
            this.#look();
            this.#looking = this.net.after(REFRESH_MS, again);
        };
        this.net.cancel(this.#looking);
        this.#looking = this.net.after(300, again);
        this.onChange();
    }

    connect(addr) {
        const adv = this.#sending;
        if (this.conn) return;
        this.scanning = false;
        this.ended = null;
        const known = this.#found.get(addr);
        const conn = (this.conn = { state: "connecting", addr, name: known?.name ?? "", mtu: 23, services: [], values: new Map(), subscribed: new Set(), log: [] });
        this.onChange();
        const fail = () => {
            if (this.conn !== conn) return;
            this.conn = null;
            this.ended = "gone";
            this.onChange();
        };
        if (!adv || !adv.connectable || addr !== this.#addr) return void this.net.after(SUPERVISION_MS, fail);
        this.net.after(CONNECT_MS + this.net.random(Math.min(adv.intervalMs, 1000)), () => {
            if (this.conn !== conn) return;
            if (!this.on || this.#adv === null) return fail();
            this.#asked = [];
            conn.linked = true;
            this.send(AIR.CONNECTED, [1], this.phone);
            // The app asks what the device offers.
            this.net.after(DISCOVER_MS, () => {
                if (this.conn !== conn) return;
                conn.state = "open";
                conn.services = this.#table;
                this.onChange();
            });
        });
    }

    disconnect() {
        const { conn } = this;
        if (!conn) return;
        if (!conn.linked) {
            this.conn = null;
            return this.onChange();
        }
        this.#soon(() => this.conn === conn && this.#closed(null));
    }

    /** Both sides know. The board's stack advertises again by itself. */
    #closed(why) {
        const told = this.#joined;
        this.#cut(why);
        if (told) this.send(AIR.DISCONNECTED);
    }

    #cut(why) {
        this.net.cancel(this.#drop);
        this.#drop = undefined;
        if (!this.conn) return;
        this.conn = null;
        this.ended = why;
        for (const a of this.#asked.splice(0)) a.done(null);
        if (this.#adv) this.#adv.since = this.net.now;
        this.onChange();
    }

    /** At the next meeting of the phone and the board. */
    #soon(fn) {
        const { now } = this.net;
        const { conn } = this;
        this.#slot = Math.max(this.#slot, (Math.floor(now / INTERVAL_MS) + 1) * INTERVAL_MS);
        this.net.after(this.#slot - now, () => this.conn === conn && fn());
    }

    #char(handle) {
        for (const s of this.conn?.services ?? []) for (const c of s.chars) if (c.handle === handle) return c;
        return null;
    }

    #ask(kind, handle, ...parts) {
        return new Promise((done) => {
            this.#asked.push({ kind, handle, done });
            this.#soon(() => (this.#joined ? this.send(kind === "read" ? AIR.READ : AIR.WRITE, [handle & 255, handle >> 8], ...parts) : undefined));
        });
    }

    #answer(kind, handle, value) {
        const i = this.#asked.findIndex((a) => a.kind === kind && a.handle === handle);
        if (i < 0) return;
        this.#soon(() => {
            const j = this.#asked.findIndex((a) => a.kind === kind && a.handle === handle);
            if (j < 0) return;
            const [a] = this.#asked.splice(j, 1);
            if (kind === "read") this.#value(handle, value, "read");
            a.done(value);
        });
    }

    #note(handle, value, how) {
        const { log } = this.conn;
        log.push({ at: this.net.now, handle, value, how });
        if (log.length > KEEP) log.shift();
    }

    #value(handle, value, how) {
        this.#note(handle, value, how);
        this.conn.values.set(handle, { value, how, at: this.net.now, count: (this.conn.values.get(handle)?.count ?? 0) + 1 });
        this.onReceive(handle, value, how);
        this.onChange();
    }

    /** Something came from the board: a read's answer, a notification. */
    onReceive = (_handle, _value, _how) => {};

    #notified(op, handle, value) {
        this.#soon(() => {
            if (op === 2) this.#soon(() => this.#joined && this.send(AIR.INDICATED, [handle & 255, handle >> 8, 0]));
            // The board goes by what an earlier phone chose; the app does not show it then.
            if (this.conn.subscribed.has(handle)) this.#value(handle, value, op === 2 ? "indicate" : "notify");
        });
    }

    /** Each resolves to null if the connection ends first or it is not allowed. */
    async read(handle) {
        if (!(this.#char(handle)?.props & PROP.READ)) return null;
        return this.#ask("read", handle);
    }

    async write(handle, value) {
        const c = this.#char(handle);
        if (!(c?.props & (PROP.WRITE | PROP.WRITE_NO_RESPONSE)) || value.length > this.conn.mtu - 3) return null;
        this.#note(handle, value, "write");
        this.onChange();
        const answered = (c.props & PROP.WRITE) !== 0;
        if (answered) return this.#ask("write", handle, [1], value);
        this.#soon(() => this.#joined && this.send(AIR.WRITE, [handle & 255, handle >> 8, 0], value));
        return true;
    }

    async subscribe(handle, on) {
        const c = this.#char(handle);
        const cccd = c?.descs.find((d) => d.uuid === "2902");
        if (!cccd) return null;
        const { conn } = this;
        if (on) conn.subscribed.add(handle);
        const done = await this.#ask("write", cccd.handle, [1, on ? (c.props & PROP.NOTIFY ? 1 : 2) : 0, 0]);
        if (!on) conn.subscribed.delete(handle);
        this.onChange();
        return done;
    }

    requestMtu(mtu = PHONE_MTU) {
        if (this.conn?.linked) this.#soon(() => this.#joined && this.send(AIR.MTU, [mtu & 255, mtu >> 8]));
    }

    /* Home Assistant ------------------------------------------------------------------ */

    #heard() {
        const adv = this.#sending;
        if (!adv) return;
        const ads = parseAdv(adv.data);
        const service = ads.find((a) => a.type === 0x16 && u16(a.data) === 0xfcd2);
        const got = service && parseBthome(service.data.subarray(2));
        if (!got) return;
        const old = this.#bthome.get(this.#addr);
        // The same number is the same packet, heard once more.
        if (old && got.packet !== null && got.packet === old.packet) return;
        const values = new Map(old?.values);
        for (const v of got.values) values.set(v.name, v);
        this.#bthome.set(this.#addr, {
            addr: this.#addr, name: nameIn([...ads, ...parseAdv(adv.rsp)]) || "BTHome sensor", added: old?.added ?? false,
            packet: got.packet, values, at: this.net.now,
        });
        this.onChange();
    }

    /** The person adds a discovered device to Home Assistant. */
    add(addr) {
        const d = this.#bthome.get(addr);
        if (d) d.added = true;
        this.onChange();
    }

    /* For the page ---------------------------------------------------------------------- */

    snapshot() {
        const { conn } = this;
        return {
            on: this.on,
            scanning: this.scanning,
            found: [...this.#found.values()].sort((a, b) => b.rssi - a.rssi || (a.addr < b.addr ? -1 : 1)).map((d) => ({ ...d })),
            ended: this.ended,
            conn: conn && {
                state: conn.state, addr: conn.addr, name: conn.name, mtu: conn.mtu, log: [...conn.log],
                services: conn.services.map((s) => ({
                    uuid: s.uuid,
                    chars: s.chars.map((c) => ({ handle: c.handle, uuid: c.uuid, props: c.props, subscribed: conn.subscribed.has(c.handle), ...conn.values.get(c.handle) })),
                })),
            },
            bthome: [...this.#bthome.values()].map((d) => ({ ...d, values: [...d.values.values()] })),
        };
    }
}
