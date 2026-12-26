// An MQTT 3.1.1 broker for QoS 0 and 1, as Mosquitto would answer the book's
// programs: retained messages, last wills, keep-alive, names and passwords.
import { concat, text, utf8 } from "./packet.mjs";

export function topicMatches(pattern, topic) {
    if (topic.startsWith("$") && !pattern.startsWith("$")) return false;
    const p = pattern.split("/");
    const t = topic.split("/");
    for (let i = 0; i < p.length; ++i) {
        if (p[i] === "#") return true;
        if (i >= t.length || (p[i] !== "+" && p[i] !== t[i])) return false;
    }
    return p.length === t.length;
}

const string = (s) => concat([utf8(s).length >> 8, utf8(s).length & 255], utf8(s));

function packet(kind, ...body) {
    const all = concat(...body);
    const size = [];
    let n = all.length;
    do size.push((n & 127) | (n > 127 ? 128 : 0));
    while ((n >>= 7));
    return concat([kind], size, all);
}

export class Broker {
    retained = new Map();
    clients = new Map();
    /** `{topic, payload, retain, from}`; `from` is a client's name or "page". */
    onMessage = (_message) => {};
    onClients = () => {};

    /** Those who give no name may connect too (Mosquitto's `allow_anonymous`). */
    anonymous = true;

    /** `users` maps names to passwords; without it any name will do. */
    constructor(net, users) {
        this.net = net;
        this.users = users;
    }

    publish(topic, payload, { retain = false, from = "page" } = {}) {
        const data = utf8(payload);
        if (retain) {
            if (data.length) this.retained.set(topic, data);
            else this.retained.delete(topic);
        }
        for (const c of this.clients.values()) {
            if (c.topics.some((p) => topicMatches(p, topic))) c.deliver(topic, data, false);
        }
        this.onMessage({ topic, payload: data, retain, from });
    }

    listener = (conn) => {
        const broker = this;
        let got = new Uint8Array(0);
        let alive;
        const client = {
            id: undefined,
            ip: conn.remote.ip,
            topics: [],
            will: undefined,
            deliver: (topic, data, retained) => conn.send(packet(0x30 | (retained ? 1 : 0), string(topic), data)),
            drop: () => conn.abort(),
        };
        const gone = () => {
            broker.net.cancel(alive);
            if (client.id === undefined || broker.clients.get(client.id) !== client) return;
            broker.clients.delete(client.id);
            broker.onClients();
            const w = client.will;
            if (w) broker.publish(w.topic, w.payload, { retain: w.retain, from: client.id });
        };
        conn.onClose = gone;
        conn.onEnd = () => (conn.end(), gone());
        const stayAlive = () => {
            if (!client.keepalive) return;
            broker.net.cancel(alive);
            alive = broker.net.after(client.keepalive * 1500, () => conn.abort());
        };

        const connect = (body) => {
            const flags = body[7];
            let at = 10;
            const next = () => {
                const n = (body[at] << 8) | body[at + 1];
                at += 2 + n;
                return body.slice(at - n, at);
            };
            const id = text(next()) || `auto-${conn.remote.port}`;
            const will = flags & 4 ? { topic: text(next()), payload: next(), retain: (flags & 32) !== 0 } : undefined;
            const user = flags & 128 ? text(next()) : undefined;
            const password = flags & 64 ? text(next()) : undefined;
            if (user === undefined ? !broker.anonymous : broker.users && broker.users[user] !== password) {
                conn.send([0x20, 2, 0, 5]);
                conn.end();
                return;
            }
            const old = broker.clients.get(id);
            Object.assign(client, { id, will, keepalive: (body[8] << 8) | body[9] });
            broker.clients.set(id, client);
            old?.drop();
            conn.send([0x20, 2, 0, 0]);
            broker.onClients();
            stayAlive();
        };

        const handle = (kind, body) => {
            const op = kind >> 4;
            if (op === 1) return connect(body);
            if (client.id === undefined) return conn.abort();
            stayAlive();
            if (op === 3) {
                const n = (body[0] << 8) | body[1];
                const qos = (kind >> 1) & 3;
                if (qos) conn.send([0x40, 2, body[2 + n], body[3 + n]]);
                broker.publish(text(body.subarray(2, 2 + n)), body.slice(2 + n + (qos ? 2 : 0)), { retain: (kind & 1) !== 0, from: client.id });
            } else if (op === 8 || op === 10) {
                const patterns = [];
                for (let at = 2; at < body.length; ) {
                    const n = (body[at] << 8) | body[at + 1];
                    patterns.push(text(body.subarray(at + 2, at + 2 + n)));
                    at += 2 + n + (op === 8 ? 1 : 0);
                }
                client.topics = client.topics.filter((p) => !patterns.includes(p));
                if (op === 10) return conn.send([0xb0, 2, body[0], body[1]]);
                client.topics.push(...patterns);
                conn.send(concat([0x90, 2 + patterns.length, body[0], body[1]], patterns.map(() => 0)));
                for (const [topic, data] of broker.retained) {
                    if (patterns.some((p) => topicMatches(p, topic))) client.deliver(topic, data, true);
                }
                broker.onClients();
            } else if (op === 12) {
                conn.send([0xd0, 0]);
            } else if (op === 14) {
                client.will = undefined;
                conn.end();
                gone();
            }
        };

        conn.onData = (bytes) => {
            got = concat(got, bytes);
            for (;;) {
                let size = 0;
                let at = 1;
                for (let shift = 0; ; shift += 7) {
                    if (at >= got.length) return;
                    size |= (got[at] & 127) << shift;
                    if (!(got[at++] & 128)) break;
                }
                if (got.length < at + size) return;
                const [kind, body] = [got[0], got.slice(at, at + size)];
                got = got.slice(at + size);
                handle(kind, body);
            }
        };
    };
}
