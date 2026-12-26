// HTTP/1.1 for the virtual PC, phone and Internet servers.
import { concat, text, utf8 } from "./packet.mjs";

const REASON = { 200: "OK", 201: "Created", 204: "No Content", 302: "Found", 400: "Bad Request", 401: "Unauthorized", 404: "Not Found", 405: "Method Not Allowed", 409: "Conflict", 500: "Internal Server Error" };

/** Collects one message: `head` is the first line's three parts, lower-case header names. */
class Message {
    #got = new Uint8Array(0);
    head;
    headers = {};
    body;

    /** True once it is complete; without a length only `ended` completes it. */
    add(bytes, ended = false) {
        this.#got = concat(this.#got, bytes);
        if (!this.head) {
            const at = indexOf(this.#got, [13, 10, 13, 10]);
            if (at < 0) return false;
            const lines = text(this.#got.subarray(0, at)).split("\r\n");
            const [, a, b, c] = /^(\S+) (\S+) ?(.*)$/.exec(lines[0]) ?? [];
            this.head = [a, b, c];
            for (const l of lines.slice(1)) {
                const i = l.indexOf(":");
                this.headers[l.slice(0, i).trim().toLowerCase()] = l.slice(i + 1).trim();
            }
            this.#got = this.#got.slice(at + 4);
        }
        if (this.headers["transfer-encoding"]?.toLowerCase() === "chunked") {
            this.body = unchunk(this.#got) ?? (ended ? this.#got : undefined);
            return this.body !== undefined;
        }
        const length = this.headers["content-length"];
        this.body = length === undefined ? this.#got : this.#got.subarray(0, Number(length));
        return ended || (length !== undefined && this.#got.length >= Number(length));
    }
}

function indexOf(bytes, what) {
    for (let i = 0; i + what.length <= bytes.length; ++i) {
        if (what.every((x, j) => bytes[i + j] === x)) return i;
    }
    return -1;
}

function unchunk(bytes) {
    const parts = [];
    for (let at = 0; ; ) {
        const line = indexOf(bytes.subarray(at), [13, 10]);
        if (line < 0) return undefined;
        const n = parseInt(text(bytes.subarray(at, at + line)), 16);
        if (!n) return concat(...parts);
        if (bytes.length < at + line + 4 + n) return undefined;
        parts.push(bytes.subarray(at + line + 2, at + line + 2 + n));
        at += line + 4 + n;
    }
}

export const json = (value, status = 200) => ({ status, type: "application/json", body: JSON.stringify(value) });

/**
 * A listener that answers each request with what `handler(request, reply)` returns.
 * A handler that returns nothing calls `reply(response)` later; it may set
 * `request.onGone` to hear that nobody waits for it any more.
 */
export const serveHttp = (handler) => (conn) => {
    const m = new Message();
    let done = false;
    conn.onData = (bytes) => {
        if (done || !m.add(bytes)) {
            // A GET has no length and no body: its head is all of it.
            if (done || !m.head || m.headers["content-length"] || m.headers["transfer-encoding"]) return;
        }
        done = true;
        const url = new URL(m.head[1], "http://host");
        const request = { method: m.head[0], path: decodeURIComponent(url.pathname), query: url.searchParams, headers: m.headers, body: m.body, from: conn.remote.ip };
        const now = handler(request, reply);
        if (now) return reply(now);
        const gone = () => {
            request.onGone?.();
            request.onGone = undefined;
        };
        conn.onClose = gone;
        conn.onEnd = () => {
            gone();
            conn.end();
        };
    };
    const reply = (r) => {
        const body = utf8(r.body ?? "");
        const head = { "Content-Type": r.type ?? "text/plain; charset=utf-8", "Content-Length": body.length, Connection: "close", ...r.headers };
        conn.send(`HTTP/1.1 ${r.status ?? 200} ${REASON[r.status ?? 200] ?? ""}\r\n${Object.entries(head).map(([k, v]) => `${k}: ${v}\r\n`).join("")}\r\n`);
        if (m.head[0] !== "HEAD") conn.send(body);
        conn.end();
    };
};

/**
 * What a browser does with an open connection: one request.
 * `done({status, headers, body})` or `done({error})`.
 */
export function requestOver(conn, { method = "GET", host, path = "/", headers = {}, body }, done) {
    const m = new Message();
    let over = false;
    const finish = (r) => {
        if (over) return;
        over = true;
        done(r);
    };
    const result = () => ({ status: Number(m.head[1]), headers: m.headers, body: m.body });
    const data = body === undefined ? undefined : utf8(body);
    conn.onOpen = () => {
        const all = { Host: host, Connection: "close", "User-Agent": "Mozilla/5.0 (Simupico)", Accept: "*/*", ...(data ? { "Content-Length": data.length } : {}), ...headers };
        conn.send(`${method} ${path} HTTP/1.1\r\n${Object.entries(all).map(([k, v]) => `${k}: ${v}\r\n`).join("")}\r\n`);
        if (data) conn.send(data);
    };
    conn.onData = (bytes) => {
        if (!m.add(bytes)) return;
        finish(result());
        conn.end();
    };
    conn.onEnd = () => {
        if (m.add(new Uint8Array(0), true) || m.head) finish(result());
        conn.end();
    };
    conn.onClose = (error) => {
        // Boards often close with bytes unread, which resets: what came counts.
        if (m.head && m.body) finish(result());
        else finish({ error: error ?? "empty" });
    };
}
