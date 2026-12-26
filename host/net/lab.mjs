// The machines the textbook's reader has at home: a PC, a home server with an
// MQTT broker and Home Assistant, and a phone. What they saw goes to the page
// as plain objects; what a person does comes in through the methods.
import { Host, Network } from "./network.mjs";
import { serveHttp } from "./http.mjs";
import { buildInternet } from "./internet.mjs";
import { Broker } from "./mqtt.mjs";
import { Telegram } from "./telegram.mjs";
import { Models, PcAgent } from "./llm.mjs";
import { text } from "./packet.mjs";
import { hex, hmacSha256, sha256 } from "./sha256.mjs";

export const PC_IP = "192.168.0.10";
export const HOME_IP = "192.168.0.50";
export const MQTT_USER = "pico";
export const MQTT_PASSWORD = "pico-password";
export const OTA_KEY = "change-this-key";

const KEEP = 200;

export class Lab {
    /** What the PC received: `{at, kind: "http" | "udp", from, text}`, newest last. */
    pcLog = [];
    /** UDP streams by port: `{port, packets, bytes, last}`. */
    streams = new Map();
    /** MQTT messages: `{at, broker, topic, payload, retain, from}`. */
    messages = [];
    entities = new Map();
    /** The PC's web folder, path to bytes. */
    pcFiles = new Map();
    onChange = () => {};

    /** `wall` and `seed` as for Network; `packages`: what mip finds, name to `{path: source}`. */
    constructor({ packages = {}, ...options } = {}) {
        this.packages = packages;
        const net = (this.net = new Network(options));
        const changed = () => this.onChange();
        net.onChange = changed;
        const add = (name, ip, mac, delay) => {
            const host = new Host(net, { name, ip, mac, delay });
            net.lan.push(host);
            return host;
        };
        this.pc = add("pc", PC_IP, "02:51:4d:00:00:10", 2);
        this.home = add("homeassistant", HOME_IP, "02:51:4d:00:00:50", 2);
        this.phone = add("phone", "192.168.0.30", "02:51:4d:00:00:30", 4);

        this.pc.tcp.set(8000, serveHttp((r) => this.#pcServer(r)));
        this.pc.udp.set("*", (data, from, _reply, port) => {
            const s = this.streams.get(port) ?? { port, packets: 0, bytes: 0 };
            Object.assign(s, { packets: s.packets + 1, bytes: s.bytes + data.length, last: data, from: from.ip });
            this.streams.set(port, s);
            changed();
        });

        this.broker = new Broker(net, { [MQTT_USER]: MQTT_PASSWORD });
        this.home.tcp.set(1883, this.broker.listener);
        this.telegram = new Telegram(net);
        this.models = new Models(net);
        this.pc.tcp.set(11434, serveHttp(this.models.ollama));
        this.agent = new PcAgent(net, this.pc);
        for (const x of [this.telegram, this.models, this.agent]) x.onChange = changed;
        this.publicBroker = buildInternet(net, () => this.packages, this.telegram, this.models).broker;
        for (const [name, b] of [["home", this.broker], ["public", this.publicBroker]]) {
            b.onClients = changed;
            b.onMessage = (m) => {
                this.messages.push({ at: net.now, broker: name, topic: m.topic, payload: text(m.payload), retain: m.retain, from: m.from });
                if (this.messages.length > KEEP) this.messages.shift();
                if (name === "home") this.#homeAssistant(m.topic, text(m.payload));
                changed();
            };
        }
    }

    /* The PC ------------------------------------------------------------------ */

    #note(entry) {
        this.pcLog.push({ at: this.net.now, ...entry });
        if (this.pcLog.length > KEEP) this.pcLog.shift();
        this.onChange();
    }

    #pcServer(r) {
        if (r.method === "POST" && r.path === "/data") {
            const body = text(r.body);
            this.#note({ kind: "http", from: r.from, text: body });
            try {
                JSON.parse(body);
            } catch {
                return { status: 400, body: "not JSON" };
            }
            return { type: "application/json", body: '{"ok": true}' };
        }
        if (r.method !== "GET" && r.method !== "HEAD") return { status: 405 };
        const file = this.pcFiles.get(r.path.slice(1));
        this.#note({ kind: "http", from: r.from, text: `${r.method} ${r.path} ${file ? 200 : 404}` });
        return file ? { type: "application/octet-stream", body: file } : { status: 404, body: "File not found" };
    }

    /** Puts a release on the PC, signed as the book's make_manifest.py does. */
    release(files, version, key = OTA_KEY) {
        const list = Object.entries(files).map(([path, data]) => ({ path, bytes: typeof data === "string" ? new TextEncoder().encode(data) : data }));
        const manifest = JSON.stringify({ version, files: list.map(({ path, bytes }) => ({ path, size: bytes.length, sha256: hex(sha256(bytes)) })) });
        this.pcFiles = new Map(list.map(({ path, bytes }) => [path, bytes]));
        this.pcFiles.set("manifest.json", new TextEncoder().encode(manifest));
        this.pcFiles.set("manifest.sig", new TextEncoder().encode(hex(hmacSha256(key, manifest))));
        this.version = version;
        this.onChange();
    }

    /* Home Assistant ------------------------------------------------------------ */

    #homeAssistant(topic, payload) {
        const [, component, id] = /^homeassistant\/([^/]+)\/(.+)\/config$/.exec(topic) ?? [];
        if (id) {
            if (!payload) return void this.entities.delete(`${component}/${id}`);
            let config;
            try {
                config = JSON.parse(payload);
            } catch {
                return;
            }
            const known = (t) => t && this.broker.retained.has(t) ? text(this.broker.retained.get(t)) : undefined;
            const old = this.entities.get(`${component}/${id}`);
            const state = config.state_topic ?? config.position_topic;
            this.entities.set(`${component}/${id}`, {
                id: `${component}/${id}`,
                component,
                config,
                state: known(state) ?? old?.state,
                online: config.availability_topic ? (known(config.availability_topic) ?? (old?.online ? "online" : "")) === (config.payload_available ?? "online") : true,
            });
            return;
        }
        for (const e of this.entities.values()) {
            const c = e.config;
            if (topic === (c.state_topic ?? c.position_topic)) e.state = payload;
            if (topic === c.availability_topic) e.online = payload === (c.payload_available ?? "online");
        }
    }

    /** A switch is set to true or false, a cover to 0…100, anything else to a text. */
    command(id, value) {
        const e = this.entities.get(id);
        if (!e) return;
        const c = e.config;
        const topic = e.component === "cover" ? c.set_position_topic : c.command_topic;
        const payload = e.component === "switch" ? (value ? (c.payload_on ?? "ON") : (c.payload_off ?? "OFF")) : String(value);
        if (topic) this.broker.publish(topic, payload, { from: "Home Assistant" });
    }

    publish(broker, topic, payload, retain) {
        (broker === "home" ? this.broker : this.publicBroker).publish(topic, payload, { retain });
    }

    /* The phone ------------------------------------------------------------------- */

    /** The phone joins the board's access point, or goes back home. */
    phoneJoin(password) {
        return new Promise((resolve) => this.net.joinBoard(this.phone, password, resolve));
    }

    phoneHome() {
        this.net.leaveBoard();
    }

    /** One request from the phone's browser: `{status, headers, body, ms}` or `{error, ms}`. */
    fetch(url, options = {}) {
        const started = this.net.now;
        return new Promise((resolve) => this.phone.fetch(url, options, (r) => resolve({ ...r, ms: this.net.now - started })));
    }

    /* For the page ------------------------------------------------------------------ */

    /** Everything the page shows, as plain data. */
    snapshot() {
        const { net } = this;
        const { on, wan, ssid, password, rssi } = net.router;
        return {
            now: net.now,
            router: { on, wan, ssid, password, rssi },
            board: { ...net.board },
            // Its password is for the program to say.
            ap: net.ap && { ssid: net.ap.ssid, open: !net.ap.password },
            ble: net.bluetooth.snapshot(),
            phone: { ip: this.phone.ip, onAp: net.guest === this.phone },
            pcLog: [...this.pcLog],
            streams: [...this.streams.values()].map((s) => ({ ...s, last: s.last.slice(0, 24) })),
            version: this.version ?? null,
            telegram: { messages: [...this.telegram.messages], waiting: this.telegram.waiting, polling: this.telegram.polling },
            models: { up: this.models.up, log: [...this.models.log] },
            agent: { busy: this.agent.busy, log: [...this.agent.log] },
            anonymous: this.broker.anonymous,
            clients: [...this.broker.clients.values()].map((c) => ({ id: c.id, topics: [...c.topics] })),
            messages: [...this.messages],
            entities: [...this.entities.values()].map((e) => ({
                id: e.id,
                component: e.component,
                name: e.config.name ?? e.id,
                device: e.config.device?.name ?? "",
                unit: e.config.unit_of_measurement ?? "",
                on: e.config.payload_on ?? "ON",
                state: e.state ?? null,
                online: e.online,
            })),
        };
    }
}
