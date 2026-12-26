// DHCP: the router's server, and the phone's client when it joins the board's
// own access point.
import { concat, ipBytes, ipText, macBytes, macText, text } from "./packet.mjs";

const COOKIE = [99, 130, 83, 99];
export const DISCOVER = 1;
export const OFFER = 2;
export const REQUEST = 3;
export const ACK = 5;
export const NAK = 6;

export function parseDhcp(m) {
    const options = {};
    for (let i = 240; i < m.length && m[i] !== 255; i += m[i] ? 2 + m[i + 1] : 1) {
        if (m[i]) options[m[i]] = m.subarray(i + 2, i + 2 + m[i + 1]);
    }
    return {
        op: m[0],
        xid: m.slice(4, 8),
        ciaddr: ipText(m.subarray(12, 16)),
        yiaddr: ipText(m.subarray(16, 20)),
        mac: macText(m.subarray(28, 34)),
        type: options[53]?.[0],
        wanted: options[50] && ipText(options[50]),
        server: options[54] && ipText(options[54]),
        router: options[3] && ipText(options[3]),
        dns: options[6] && ipText(options[6].subarray(0, 4)),
        name: options[12] && text(options[12]),
    };
}

function message(op, xid, mac, yiaddr, options) {
    const head = new Uint8Array(236);
    head.set([op, 1, 6, 0]);
    head.set(xid, 4);
    head.set(ipBytes(yiaddr), 16);
    head.set(macBytes(mac), 28);
    return concat(head, COOKIE, ...options.map(([code, data]) => concat([code, data.length], data)), [255]);
}

export function reply(type, request, server, ip) {
    const all = [[53, [type]], [54, ipBytes(server)]];
    if (type !== NAK) all.push([51, [0, 0, 0x1c, 0x20]], [1, [255, 255, 255, 0]], [3, ipBytes(server)], [6, ipBytes(server)]);
    return message(2, request.xid, request.mac, type === NAK ? "0.0.0.0" : ip, all);
}

export function ask(type, xid, mac, name, offer) {
    const all = [[53, [type]], [55, [1, 3, 6]], [12, new TextEncoder().encode(name)]];
    if (offer) all.push([50, ipBytes(offer.yiaddr)], [54, ipBytes(offer.server)]);
    return message(1, xid, mac, "0.0.0.0", all);
}
