// DNS messages, for the router's name server and for mDNS.
import { concat, ipBytes, ipText, text, utf8 } from "./packet.mjs";

const label = (name) => concat(...name.split(".").flatMap((part) => [[utf8(part).length], utf8(part)]), [0]);
const CACHE_FLUSH = 0x80;

function readName(m, at) {
    const parts = [];
    let end;
    for (let hops = 0; m[at] && hops < 32; ++hops) {
        if (m[at] >= 0xc0) {
            end ??= at + 2;
            at = ((m[at] & 63) << 8) | m[at + 1];
            continue;
        }
        parts.push(text(m.subarray(at + 1, at + 1 + m[at])));
        at += m[at] + 1;
    }
    return { name: parts.join("."), end: end ?? at + 1 };
}

/** The first question: `{id, name, type}`, or null. */
export function question(m) {
    if (m.length < 17 || m[2] & 0x80 || !(m[4] | m[5])) return null;
    const { name, end } = readName(m, 12);
    return { id: (m[0] << 8) | m[1], name, type: (m[end] << 8) | m[end + 1], raw: m.subarray(12, end + 4) };
}

/** Answers `q` with an address, with none (another type), or with "no such name" (null). */
export function answer(q, ip) {
    const found = ip && q.type === 1;
    const head = [q.id >> 8, q.id & 255, 0x81, ip ? 0x80 : 0x83, 0, 1, 0, found ? 1 : 0, 0, 0, 0, 0];
    return concat(head, q.raw, found ? [0xc0, 12, 0, 1, 0, 1, 0, 0, 0, 60, 0, 4, ...ipBytes(ip)] : []);
}

export const ask = (id, name) => concat([id >> 8, id & 255, id ? 1 : 0, 0, 0, 1, 0, 0, 0, 0, 0, 0], label(name), [0, 1, 0, 1]);

/** The address `name` has in an answer; null if the answer has none. */
export function addressIn(m, name) {
    if (!(m[2] & 0x80)) return undefined;
    const counts = [4, 6, 8, 10].map((i) => (m[i] << 8) | m[i + 1]);
    let at = 12;
    for (let i = 0; i < counts[0]; ++i) at = readName(m, at).end + 4;
    for (let i = 0; i < counts[1] + counts[2] + counts[3]; ++i) {
        const r = readName(m, at);
        const type = (m[r.end] << 8) | m[r.end + 1];
        const len = (m[r.end + 8] << 8) | m[r.end + 9];
        if (type === 1 && (m[r.end + 2] & ~CACHE_FLUSH) === 0 && r.name.toLowerCase() === name.toLowerCase()) {
            return ipText(m.subarray(r.end + 10, r.end + 14));
        }
        at = r.end + 10 + len;
    }
    return null;
}
