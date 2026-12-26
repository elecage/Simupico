// Ethernet, ARP, IPv4, ICMP, UDP and TCP frames as bytes.

export const BROADCAST = "ff:ff:ff:ff:ff:ff";

export const macBytes = (mac) => mac.split(":").map((x) => parseInt(x, 16));
export const ipBytes = (ip) => ip.split(".").map(Number);
export const macText = (b) => Array.from(b, (x) => x.toString(16).padStart(2, "0")).join(":");
export const ipText = (b) => Array.from(b).join(".");
export const text = (b) => new TextDecoder().decode(b);
export const utf8 = (s) => (typeof s === "string" ? new TextEncoder().encode(s) : s);

export function concat(...parts) {
    const all = parts.map((p) => (p instanceof Uint8Array ? p : Uint8Array.from(p)));
    const out = new Uint8Array(all.reduce((n, p) => n + p.length, 0));
    let at = 0;
    for (const p of all) {
        out.set(p, at);
        at += p.length;
    }
    return out;
}

const u16 = (n) => [(n >> 8) & 255, n & 255];
const u32 = (n) => [(n >>> 24) & 255, (n >>> 16) & 255, (n >>> 8) & 255, n & 255];

function checksum(...parts) {
    let sum = 0;
    for (const p of parts) {
        for (let i = 0; i < p.length; i += 2) sum += (p[i] << 8) | (p[i + 1] ?? 0);
    }
    while (sum > 0xffff) sum = (sum & 0xffff) + (sum >>> 16);
    return ~sum & 0xffff;
}

export const ethernet = (dst, src, type, payload) => concat(macBytes(dst), macBytes(src), u16(type), payload);

/** `op` 1 asks who has `to.ip`, 2 answers. */
export function arp(op, from, to) {
    const body = [0, 1, 8, 0, 6, 4, ...u16(op), ...macBytes(from.mac), ...ipBytes(from.ip), ...macBytes(op === 1 ? "00:00:00:00:00:00" : to.mac), ...ipBytes(to.ip)];
    return ethernet(op === 1 ? BROADCAST : to.mac, from.mac, 0x0806, body);
}

let ipId = 1;
export function ipv4(proto, src, dst, payload) {
    const head = Uint8Array.from([0x45, 0, ...u16(20 + payload.length), ...u16(ipId++), 0x40, 0, 64, proto, 0, 0, ...ipBytes(src), ...ipBytes(dst)]);
    head.set(u16(checksum(head)), 10);
    return concat(head, payload);
}

const pseudo = (proto, src, dst, len) => [...ipBytes(src), ...ipBytes(dst), 0, proto, ...u16(len)];

export function udp(src, sport, dst, dport, data) {
    const len = 8 + data.length;
    const seg = concat(u16(sport), u16(dport), u16(len), [0, 0], data);
    seg.set(u16(checksum(pseudo(17, src, dst, len), seg) || 0xffff), 6);
    return ipv4(17, src, dst, seg);
}

export const FIN = 1;
export const SYN = 2;
export const RST = 4;
export const PSH = 8;
export const ACK = 16;

export function tcp(src, sport, dst, dport, { seq, ack = 0, flags, window = 0xffff, mss, data = [] }) {
    const options = mss ? [2, 4, ...u16(mss)] : [];
    const seg = concat(u16(sport), u16(dport), u32(seq), u32(ack), [(5 + options.length / 4) << 4, flags], u16(window), [0, 0, 0, 0], options, data);
    seg.set(u16(checksum(pseudo(6, src, dst, seg.length), seg)), 16);
    return ipv4(6, src, dst, seg);
}

export function icmpEchoReply(src, dst, request) {
    const body = request.slice();
    body[0] = 0;
    body.set([0, 0], 2);
    body.set(u16(checksum(body)), 2);
    return ipv4(1, src, dst, body);
}

const get16 = (b, i) => (b[i] << 8) | b[i + 1];
const get32 = (b, i) => ((b[i] << 24) | (b[i + 1] << 16) | (b[i + 2] << 8) | b[i + 3]) >>> 0;

/** Null for what the virtual network does not speak, IPv6 above all. */
export function parse(frame) {
    const eth = { dst: macText(frame.subarray(0, 6)), src: macText(frame.subarray(6, 12)) };
    const type = get16(frame, 12);
    const p = frame.subarray(14);
    if (type === 0x0806) {
        return { eth, arp: { op: get16(p, 6), mac: macText(p.subarray(8, 14)), ip: ipText(p.subarray(14, 18)), target: ipText(p.subarray(24, 28)) } };
    }
    if (type !== 0x0800) return null;
    const head = (p[0] & 15) * 4;
    const ip = { proto: p[9], src: ipText(p.subarray(12, 16)), dst: ipText(p.subarray(16, 20)) };
    const body = p.slice(head, get16(p, 2));
    if (ip.proto === 17) {
        return { eth, ip, udp: { sport: get16(body, 0), dport: get16(body, 2), data: body.subarray(8) } };
    }
    if (ip.proto === 6) {
        const at = (body[12] >> 4) * 4;
        let mss = 536;
        for (let i = 20; i < at && body[i]; i += body[i] === 1 ? 1 : body[i + 1] || 1) {
            if (body[i] === 2) mss = get16(body, i + 2);
        }
        return {
            eth,
            ip,
            tcp: { sport: get16(body, 0), dport: get16(body, 2), seq: get32(body, 4), ack: get32(body, 8), flags: body[13], window: get16(body, 14), mss, data: body.subarray(at) },
        };
    }
    if (ip.proto === 1) return { eth, ip, icmp: body };
    return null;
}
