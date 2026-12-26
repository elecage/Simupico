// SHA-256 and HMAC, for file names of the package index and update signatures.
import { concat, utf8 } from "./packet.mjs";

const primes = (n) => {
    const out = [];
    for (let x = 2; out.length < n; ++x) if (out.every((p) => x % p)) out.push(x);
    return out;
};
const fraction = (x) => ((x % 1) * 2 ** 32) >>> 0;
const K = primes(64).map((p) => fraction(Math.cbrt(p)));
const H = primes(8).map((p) => fraction(Math.sqrt(p)));
const rotate = (x, n) => (x >>> n) | (x << (32 - n));

export function sha256(data) {
    const bytes = utf8(data);
    const size = Math.ceil((bytes.length + 9) / 64) * 64;
    const m = new Uint8Array(size);
    m.set(bytes);
    m[bytes.length] = 0x80;
    const view = new DataView(m.buffer);
    view.setUint32(size - 8, Math.floor(bytes.length / 2 ** 29));
    view.setUint32(size - 4, bytes.length * 8);
    const h = [...H];
    const w = new Int32Array(64);
    for (let at = 0; at < size; at += 64) {
        for (let i = 0; i < 16; ++i) w[i] = view.getInt32(at + i * 4);
        for (let i = 16; i < 64; ++i) {
            const [x, y] = [w[i - 15], w[i - 2]];
            w[i] = w[i - 16] + (rotate(x, 7) ^ rotate(x, 18) ^ (x >>> 3)) + w[i - 7] + (rotate(y, 17) ^ rotate(y, 19) ^ (y >>> 10));
        }
        let [a, b, c, d, e, f, g, k] = h;
        for (let i = 0; i < 64; ++i) {
            const t1 = (k + (rotate(e, 6) ^ rotate(e, 11) ^ rotate(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) | 0;
            const t2 = ((rotate(a, 2) ^ rotate(a, 13) ^ rotate(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) | 0;
            [k, g, f, e, d, c, b, a] = [g, f, e, (d + t1) | 0, c, b, a, (t1 + t2) | 0];
        }
        [a, b, c, d, e, f, g, k].forEach((x, i) => (h[i] = (h[i] + x) | 0));
    }
    const out = new Uint8Array(32);
    h.forEach((x, i) => new DataView(out.buffer).setInt32(i * 4, x));
    return out;
}

export const hex = (bytes) => Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");

export function hmacSha256(key, data) {
    const k = new Uint8Array(64);
    k.set(utf8(key).length > 64 ? sha256(key) : utf8(key));
    return sha256(concat(k.map((x) => x ^ 0x5c), sha256(concat(k.map((x) => x ^ 0x36), utf8(data)))));
}
