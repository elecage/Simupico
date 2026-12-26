// The air around the board: a home router, the machines behind it, and the
// board's own access point. port/wifi.c is the other end; the kinds and orders
// of its messages are listed in port/simhost.h.
//
// Times inside are milliseconds that go on when the board restarts; the board's
// clock (nanoseconds since reset) is translated at the edge.
import * as pk from "./packet.mjs";
import { parseDhcp, reply as dhcpReply, ask as dhcpAsk, DISCOVER, OFFER, REQUEST, ACK as DHCP_ACK, NAK } from "./dhcp.mjs";
import { addressIn, answer, ask as dnsAsk, question } from "./dns.mjs";
import { Conn } from "./tcp.mjs";
import { requestOver } from "./http.mjs";
import { Ble } from "./ble.mjs";

const RX = { STA: 0, AP: 1, JOINED: 2, LINK: 3, SCAN: 4, SCAN_DONE: 5 };
const WIFI = { ON: 0, OFF: 1, JOIN: 2, LEAVE: 3, SCAN: 4, AP: 5, RSSI: 6, CHANNEL: 7, PM: 8 };
const LINK = { DOWN: 0, FAIL: -1, NONET: -2, BADAUTH: -3 };
const SEC = { OPEN: 0, WPA2: 5, WPA_WPA2: 7 };

// Estimates of what the radio takes, in ms.
const JOIN_MS = 1100;
const BAD_KEY_MS = 2600;
const NOT_FOUND_MS = 2300;
const SCAN_MS = 1900;
const BEACON_LOSS_MS = 3000;
const BEACON_MS = 102;
const AWAKE_MS = 200;
const FRAME_MS = 0.15;
const BITS_PER_MS = 20_000;
/** Weaker than this nothing can be joined, and a link is lost. */
const WEAKEST_DBM = -88;

export const ROUTER_IP = "192.168.0.1";
const ROUTER_MAC = "02:51:4d:00:00:01";
const AP_IP = "192.168.4.1";
const FIRST_LEASE = 23;

/** What other people's routers around here are called. */
const NEIGHBOURS = [
    { ssid: "iptime_2G", channel: 1, rssi: -71, security: SEC.WPA2, bssid: "02:51:4d:10:00:01" },
    { ssid: "Cafe_Free_WiFi", channel: 11, rssi: -80, security: SEC.OPEN, bssid: "02:51:4d:10:00:02" },
    { ssid: "olleh_4C1D", channel: 6, rssi: -84, security: SEC.WPA_WPA2, bssid: "02:51:4d:10:00:03" },
];

/** A machine with an address. `tcp` maps ports to listeners, `udp` to receivers. */
export class Host {
    tcp = new Map();
    udp = new Map();
    itf = 0;
    #conns = new Map();
    #port = 49152;

    constructor(net, { name, ip, mac, delay = 2, ping = true }) {
        Object.assign(this, { net, name, ip, mac, delay, ping });
    }

    #emit(remote, port) {
        return (fields) => this.send(remote.ip, pk.tcp(this.ip, port, remote.ip, remote.port, fields));
    }

    send(ip, packet) {
        this.net.toBoard(this, ip, packet);
    }

    sendUdp(ip, dport, sport, data) {
        this.send(ip, pk.udp(this.ip, sport, ip, dport, pk.utf8(data)));
    }

    /** A connection to the board; set its handlers before the next event. */
    connect(ip, port) {
        const local = this.#port++;
        if (this.#port > 65000) this.#port = 49152;
        const remote = { ip, port };
        const conn = new Conn(this.net, { ip: this.ip, port: local }, remote, this.#emit(remote, local));
        this.#conns.set(`${ip}:${port}:${local}`, conn);
        conn.connect();
        return conn;
    }

    receive({ ip, tcp, udp, icmp }) {
        if (icmp) {
            if (icmp[0] === 8 && this.ping) this.send(ip.src, pk.icmpEchoReply(this.ip, ip.src, icmp));
        } else if (udp) {
            const handler = this.udp.get(udp.dport) ?? this.udp.get("*");
            handler?.(udp.data.slice(), { ip: ip.src, port: udp.sport }, (data) => this.sendUdp(ip.src, udp.sport, udp.dport, data), udp.dport);
        } else if (tcp) {
            const key = `${ip.src}:${tcp.sport}:${tcp.dport}`;
            let conn = this.#conns.get(key);
            if (conn && conn.state !== "closed" && !(tcp.flags === pk.SYN && conn.state === "open")) return conn.receive(tcp);
            this.#conns.delete(key);
            const remote = { ip: ip.src, port: tcp.sport };
            const listener = this.tcp.get(tcp.dport);
            if (tcp.flags === pk.SYN && listener) {
                conn = new Conn(this.net, { ip: this.ip, port: tcp.dport }, remote, this.#emit(remote, tcp.dport));
                this.#conns.set(key, conn);
                conn.accept(tcp, listener);
            } else if (!(tcp.flags & pk.RST)) {
                const len = tcp.data.length + (tcp.flags & (pk.SYN | pk.FIN) ? 1 : 0);
                this.send(ip.src, pk.tcp(this.ip, tcp.dport, ip.src, tcp.sport, { seq: tcp.ack, ack: (tcp.seq + len) >>> 0, flags: pk.RST | pk.ACK }));
            }
        }
    }

    /** One HTTP request to the board; names ending in .local are looked up. */
    fetch(url, options, done) {
        const u = new URL(url);
        const go = (ip) => {
            if (!ip) return done({ error: "name" });
            requestOver(this.connect(ip, Number(u.port) || 80), { ...options, host: u.host, path: u.pathname + u.search }, done);
        };
        if (/^[\d.]+$/.test(u.hostname)) go(u.hostname);
        else this.lookup(u.hostname, go);
    }

    /** Lookups of .local names under way: the answers all come to one port. */
    #waiting = new Set();

    /** `done(ip)`, or `done(null)` when nobody answers. */
    lookup(name, done) {
        const local = name.endsWith(".local");
        const sport = local ? 5353 : this.#port++;
        const finish = (ip) => {
            this.net.cancel(timer);
            this.net.cancel(again);
            if (!local) this.udp.delete(sport);
            else if (this.#waiting.delete(hear) && !this.#waiting.size) this.udp.delete(sport);
            done(ip);
        };
        const hear = (data) => {
            const ip = addressIn(data, name);
            if (ip !== undefined && (ip || !local)) finish(ip);
        };
        const timer = this.net.after(2000, () => finish(null));
        let again;
        if (local) {
            const ask = () => this.sendUdp("224.0.0.251", 5353, 5353, dnsAsk(0, name));
            this.#waiting.add(hear);
            this.udp.set(sport, (data) => [...this.#waiting].forEach((h) => h(data)));
            // Who has just told everybody its address stays silent for a second (RFC 6762, 6).
            again = this.net.after(1000, ask);
            ask();
        } else {
            this.udp.set(sport, hear);
            this.sendUdp(this.itf ? AP_IP : ROUTER_IP, 53, sport, dnsAsk(this.net.random(0xffff), name));
        }
    }
}

export class Network {
    /** `wan`: the router's line to the Internet. */
    router = { on: true, wan: true, ssid: "my-ssid", password: "my-password", channel: 6, rssi: -48, security: SEC.WPA2, bssid: ROUTER_MAC };
    /** The board as a station: joined, its address and name. */
    board = { joined: false, ip: null, name: "", mac: null };
    /** The board's own access point while it is on: `{ssid, password, channel}`. */
    ap = null;
    /** Machines at home, and servers on the Internet by address. */
    lan = [];
    internet = new Map();
    /** Names the router can look up. */
    names = new Map();
    /** Something the page shows has changed. */
    onChange = () => {};
    /** The first question of every DNS request, for the page. */
    onLookup = (_name, _ip) => {};

    #events = [];
    #rx = [];
    #order = 0;
    #base = 0;
    #now = 0;
    /** When the last frame to the board, and from it, has gone over the air. */
    #lastTo = [0, 0];
    #lastFrom = [0, 0];
    #active = -Infinity;
    #pm = 2;
    #seed;
    #wall;
    #on = false;
    #wanted = null;

    /** `wall` is the date in seconds when the network starts, `seed` its luck. */
    constructor({ wall = Date.now() / 1000, seed = 1 } = {}) {
        this.#wall = wall;
        this.#seed = seed;
        this.gateway = new Host(this, { name: "router", ip: ROUTER_IP, mac: ROUTER_MAC });
        this.gateway.udp.set(53, (data, from, reply) => this.#dns(data, reply));
        this.gateway.udp.set(67, (data) => this.#dhcp(data));
        this.lan.push(this.gateway);
        this.bluetooth = new Ble(this, (kind, data) => this.#rx.push({ kind, data }));
        this.bluetooth.onChange = () => this.onChange();
    }

    /* Time ----------------------------------------------------------------- */

    wall() {
        return this.#wall + this.#now / 1000;
    }

    /** Puts the clocks of the Internet right: `wall` is the date in seconds. */
    setWall(wall) {
        this.#wall = wall - this.#now / 1000;
    }

    get now() {
        return this.#now;
    }

    random(below) {
        this.#seed = (Math.imul(this.#seed, 1103515245) + 12345) >>> 0;
        return Math.floor((this.#seed / 2 ** 32) * below);
    }

    after(ms, fn) {
        const event = { at: this.#now + ms, order: this.#order++, fn };
        let i = this.#events.length;
        while (i && (this.#events[i - 1].at > event.at)) --i;
        this.#events.splice(i, 0, event);
        return event;
    }

    cancel(event) {
        const i = this.#events.indexOf(event);
        if (i >= 0) this.#events.splice(i, 1);
    }

    #run(to) {
        while (this.#events.length && this.#events[0].at <= to + 1e-6) {
            const e = this.#events.shift();
            this.#now = Math.max(this.#now, e.at);
            e.fn();
        }
        this.#now = Math.max(this.#now, to);
    }

    /** The board was reset (or woke up), `offMs` after its last moment. */
    powerOn(offMs = 0) {
        this.#rx = [];
        this.#on = false;
        this.#wanted = null;
        this.#leave();
        this.#setAp(null);
        this.bluetooth.powerOff();
        this.#run(this.#now + offMs);
        this.#base = this.#now;
        this.#lastTo = [this.#now, this.#now];
        this.#lastFrom = [this.#now, this.#now];
    }

    /** Lets time pass while the board is off or asleep. */
    pass(ms) {
        this.#run(this.#now + ms);
        this.#base = this.#now;
    }

    /* What port/wifi.c calls ------------------------------------------------ */

    #sync(ns) {
        this.#run(this.#base + ns / 1e6);
    }

    #next(ns) {
        if (this.#rx.length) return ns;
        return this.#events.length ? Math.max(ns, Math.ceil((this.#events[0].at - this.#base) * 1e6)) : Infinity;
    }

    next(ns) {
        this.#sync(ns);
        return this.#next(ns);
    }

    /** `{kind, data}` of what has arrived, or undefined. */
    rx(ns) {
        this.#sync(ns);
        return this.#rx.shift();
    }

    tx(ns, itf, frame) {
        this.#sync(ns);
        const p = pk.parse(frame);
        if (p) this.#fromBoard(itf, p, frame.length);
        return this.#next(ns);
    }

    wifi(ns, what, data) {
        this.#sync(ns);
        const say = (ms, kind, bytes = []) => this.after(ms, () => this.#rx.push({ kind, data: Uint8Array.from(bytes) }));
        switch (what) {
            case WIFI.ON:
                this.#on = true;
                break;
            case WIFI.OFF:
                this.#on = false;
                this.#wanted = null;
                this.#leave();
                break;
            case WIFI.LEAVE:
                this.#wanted = null;
                this.#leave();
                break;
            case WIFI.JOIN: {
                this.#leave();
                const ssid = pk.text(data.subarray(1, 1 + data[0]));
                const wanted = (this.#wanted = { ssid, password: pk.text(data.subarray(1 + data[0])) });
                const net = this.#around().find((n) => n.ssid === ssid);
                const open = net?.security === SEC.OPEN;
                const right = net && (open ? wanted.password === "" : net === this.router && wanted.password === net.password);
                const later = (ms, fn) => this.after(ms, () => this.#wanted === wanted && fn());
                if (!net) later(NOT_FOUND_MS, () => say(0, RX.LINK, [LINK.NONET & 255]));
                else if (!right) later(BAD_KEY_MS, () => say(0, RX.LINK, [LINK.BADAUTH & 255]));
                // Somebody else's network has nothing behind it here.
                else if (net !== this.router) later(NOT_FOUND_MS, () => say(0, RX.LINK, [LINK.FAIL & 255]));
                else later(JOIN_MS + this.random(500), () => this.#join(say));
                break;
            }
            case WIFI.SCAN: {
                const only = pk.text(data);
                const seen = this.#around().filter((n) => !only || n.ssid === only);
                for (const [i, n] of [...seen, ...seen].entries()) {
                    const rssi = n.rssi + this.random(5) - 2;
                    say((SCAN_MS * (i + 1)) / (2 * seen.length + 1), RX.SCAN, [rssi & 255, n.channel, n.security, ...pk.macBytes(n.bssid), ...pk.utf8(n.ssid)]);
                }
                say(SCAN_MS, RX.SCAN_DONE);
                break;
            }
            case WIFI.AP:
                if (data.length) {
                    const ssid = pk.text(data.subarray(2, 2 + data[1]));
                    this.#setAp({ ssid, password: pk.text(data.subarray(2 + data[1])), channel: data[0] });
                } else this.#setAp(null);
                break;
            case WIFI.RSSI:
                return this.board.joined ? this.router.rssi + this.random(5) - 2 : 0;
            case WIFI.CHANNEL:
                return this.board.joined ? this.router.channel : 0;
            case WIFI.PM:
                this.#pm = data[0] & 15;
                break;
        }
        return this.#next(ns);
    }

    ble(ns, what, data) {
        this.#sync(ns);
        this.bluetooth.board(what, data);
        return this.#next(ns);
    }

    stations() {
        return this.guest ? [Uint8Array.from(pk.macBytes(this.guest.mac))] : [];
    }

    /* The router ------------------------------------------------------------- */

    #around() {
        const near = this.router.on && this.router.rssi >= WEAKEST_DBM ? [this.router] : [];
        return [...near, ...NEIGHBOURS];
    }

    #join(say) {
        const w = this.#wanted;
        const r = this.router;
        if (!r.on || r.ssid !== w.ssid || r.password !== w.password) return say(0, RX.LINK, [LINK.FAIL & 255]);
        this.board.joined = true;
        this.#rx.push({ kind: RX.JOINED, data: new Uint8Array(0) });
        this.onChange();
    }

    #leave() {
        if (!this.board.joined) return;
        Object.assign(this.board, { joined: false, ip: null });
        this.onChange();
    }

    /** Changes the router's settings: `on`, `ssid`, `password`, `rssi`. */
    setRouter(change) {
        const old = { ...this.router };
        Object.assign(this.router, change);
        const r = this.router;
        r.security = r.password ? SEC.WPA2 : SEC.OPEN;
        const cut = !r.on || r.rssi < WEAKEST_DBM || r.ssid !== old.ssid || r.password !== old.password;
        if (this.board.joined && cut) {
            this.#leave();
            const wanted = this.#wanted;
            // The board notices when beacons stop coming.
            this.after(BEACON_LOSS_MS, () => this.#wanted === wanted && !this.board.joined && this.#rx.push({ kind: RX.LINK, data: Uint8Array.of(LINK.DOWN) }));
        }
        this.onChange();
    }

    #dhcp(data) {
        const m = parseDhcp(data);
        const ip = `192.168.0.${FIRST_LEASE}`;
        const wanted = m.wanted ?? m.ciaddr;
        const type = m.type === DISCOVER ? OFFER : m.type === REQUEST ? (wanted === ip ? DHCP_ACK : NAK) : 0;
        if (!type) return;
        if (type === DHCP_ACK) {
            Object.assign(this.board, { ip, name: m.name ?? "", mac: m.mac });
            this.onChange();
        }
        // The board has no address yet: straight to its card.
        this.#toRadio(0, pk.ethernet(m.mac, ROUTER_MAC, 0x0800, pk.udp(ROUTER_IP, 67, type === NAK ? "255.255.255.255" : ip, 68, dhcpReply(type, m, ROUTER_IP, ip))), 30);
    }

    #dns(data, reply) {
        const q = question(data);
        if (!q) return;
        const known = this.names.get(q.name.toLowerCase());
        this.onLookup(q.name, known);
        // Without its line the router has nobody to ask.
        if (!this.router.wan) return;
        this.after(known ? 12 : 25, () => reply(answer(q, known)));
    }

    /* Frames ------------------------------------------------------------------ */

    #hosts(itf) {
        return itf ? (this.guest ? [this.guest] : []) : this.lan;
    }

    #fromBoard(itf, p, length) {
        if (itf ? !this.guest : !this.board.joined) return;
        this.#active = this.#now;
        // One after the other: a short frame does not overtake a long one.
        this.#lastFrom[itf] = Math.max(this.#now, this.#lastFrom[itf]) + FRAME_MS + (length * 8) / BITS_PER_MS;
        const air = this.#lastFrom[itf] - this.#now;
        if (p.arp) {
            if (!itf && p.arp.ip !== "0.0.0.0") this.#learn(p.arp.ip, p.eth.src);
            const host = p.arp.op === 1 && this.#hosts(itf).find((h) => h.ip === p.arp.target);
            if (host) this.after(host.delay + air, () => this.#toRadio(itf, pk.arp(2, host, p.arp), host.delay));
            return;
        }
        if (!itf && p.ip.src !== "0.0.0.0") this.#learn(p.ip.src, p.eth.src);
        const group = p.eth.dst === pk.BROADCAST || p.eth.dst.startsWith("01:00:5e");
        const host = (h) => this.after(h.delay + air, () => h.receive(p));
        if (group) this.#hosts(itf).forEach(host);
        else {
            const near = this.#hosts(itf).find((h) => h.mac === p.eth.dst);
            const to = near === this.gateway && p.ip.dst !== ROUTER_IP ? this.#far(p.ip.dst) : near;
            if (to) host(to);
        }
    }

    #far(ip) {
        return this.router.wan ? this.internet.get(ip) : undefined;
    }

    #learn(ip, mac) {
        if (this.board.ip === ip) return;
        Object.assign(this.board, { ip, mac });
        this.onChange();
    }

    /** From a machine to the board's address `ip`; lost if nobody has it. */
    toBoard(host, ip, packet) {
        const itf = host.itf;
        const mac = ip === "224.0.0.251" ? "01:00:5e:00:00:fb" : itf ? (this.ap && ip === AP_IP ? this.ap.mac : null) : this.board.joined && ip === this.board.ip ? this.board.mac : null;
        if (!this.router.wan && this.internet.has(host.ip)) return;
        if (!mac || (itf ? this.guest !== host : !this.board.joined)) return;
        this.#toRadio(itf, pk.ethernet(mac, this.internet.has(host.ip) ? ROUTER_MAC : host.mac, 0x0800, packet), host.delay);
    }

    #toRadio(itf, frame, delay) {
        // Asleep between beacons, the board hears of a frame at the next one.
        const asleep = !itf && this.#pm !== 0 && this.#now + delay - this.#active > AWAKE_MS;
        const ready = this.#now + delay + this.random(1000) / 700 + (asleep ? this.random(BEACON_MS) : 0);
        const at = Math.max(ready, this.#lastTo[itf]) + FRAME_MS + (frame.length * 8) / BITS_PER_MS;
        this.#lastTo[itf] = at;
        this.after(at - this.#now, () => {
            if (itf ? !this.guest : !this.board.joined) return;
            if (!itf) this.#active = this.#now;
            this.#rx.push({ kind: itf, data: frame });
        });
    }

    /* The board as an access point ---------------------------------------------- */

    /** The machine that has joined the board, or null. */
    guest = null;

    #setAp(ap) {
        if (!ap && !this.ap) return;
        this.ap = ap && { ...ap, mac: "2c:cf:67:23:50:02" };
        if (this.guest) this.leaveBoard();
        this.onChange();
    }

    /** `host` joins the board's network: `done(null)` or `done("password" | "gone" | "address")`. */
    joinBoard(host, password, done) {
        this.leaveBoard();
        const ap = this.ap;
        const home = { ip: host.ip, itf: 0 };
        this.after(1200, () => {
            if (!ap || this.ap !== ap) return done("gone");
            if (ap.password !== password) return done("password");
            this.guest = host;
            this.guestHome = home;
            Object.assign(host, { itf: 1, ip: "0.0.0.0" });
            const xid = Uint8Array.from([1, 2, 3, 4], (x) => x * 16 + this.random(16));
            const broadcast = (data) => this.#toRadio(1, pk.ethernet(pk.BROADCAST, host.mac, 0x0800, pk.udp("0.0.0.0", 68, "255.255.255.255", 67, data)), host.delay);
            const timer = this.after(4000, () => {
                host.udp.delete(68);
                this.leaveBoard();
                done("address");
            });
            host.udp.set(68, (data) => {
                const m = parseDhcp(data);
                if (m.type === OFFER) broadcast(dhcpAsk(REQUEST, xid, host.mac, host.name, m));
                if (m.type !== DHCP_ACK) return;
                this.cancel(timer);
                host.udp.delete(68);
                host.ip = m.yiaddr;
                this.onChange();
                done(null);
            });
            broadcast(dhcpAsk(DISCOVER, xid, host.mac, host.name));
            this.onChange();
        });
    }

    leaveBoard() {
        if (!this.guest) return;
        Object.assign(this.guest, this.guestHome);
        this.guest = null;
        this.onChange();
    }
}
