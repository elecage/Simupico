// The far end of port/modules/tls.py: a certificate that is only described,
// and no encryption.
import { concat, text } from "./packet.mjs";

const DAY = 86400;

/** `names` the certificate is for, `root` the authority; `wall()` gives the date. */
export const serveTls = (names, root, wall, listener) => (conn) => {
    let head = new Uint8Array(0);
    conn.onData = (bytes) => {
        head = concat(head, bytes);
        const at = head.indexOf(10);
        if (at < 0) return;
        const line = text(head.subarray(0, at));
        if (!line.startsWith("SIMTLS ")) {
            conn.send("HTTP/1.1 400 Bad Request\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
            conn.end();
            return;
        }
        const today = Math.floor(wall() / DAY) * DAY;
        conn.send(`SIMTLS ${names.join(",")}|${root}|${today - 30 * DAY}|${today + 60 * DAY}\n`);
        const rest = head.slice(at + 1);
        conn.onData = () => {};
        listener(conn);
        if (rest.length) conn.onData(rest);
    };
};
