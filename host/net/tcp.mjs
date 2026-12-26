// The far end of a TCP connection: what a PC, a phone or a server does. The
// virtual radio keeps frames in order and loses none, so what is left is the
// handshake, the board's window, and giving up on a board that is gone.
import { ACK, FIN, PSH, RST, SYN, concat, utf8 } from "./packet.mjs";

const MSS = 1460;
const RETRY_MS = 300;
const RETRIES = 6;

const after = (a, b) => ((a - b) | 0) > 0;

export class Conn {
    onOpen = () => {};
    onData = (_bytes) => {};
    /** The other side will send no more. */
    onEnd = () => this.end();
    /** Over; `error` is "reset", "refused" or "timeout" if it broke. */
    onClose = (_error) => {};

    #out = new Uint8Array(0);
    #una;
    #nxt;
    #rcv = 0;
    #window = 0;
    #mss = 536;
    #finWanted = false;
    #finSent = false;
    #peerDone = false;
    #tries = 0;
    #timer;
    #accepted;

    /**
     * @param net the network: `after(ms, fn)` and `cancel(timer)`
     * @param local, remote `{ip, port}`
     * @param emit sends the fields of one TCP segment
     */
    constructor(net, local, remote, emit) {
        Object.assign(this, { net, local, remote, emit });
        this.state = "new";
        this.#una = this.#nxt = net.random(0xffffffff) >>> 0;
    }

    connect() {
        this.state = "opening";
        this.#syn(SYN);
    }

    accept(segment, ready) {
        this.state = "accepting";
        this.#accepted = ready;
        this.#mss = Math.min(MSS, segment.mss);
        this.#window = segment.window;
        this.#rcv = (segment.seq + 1) >>> 0;
        this.#syn(SYN | ACK);
    }

    #syn(flags) {
        this.emit({ seq: this.#una, ack: this.#rcv, flags, mss: MSS });
        this.#nxt = (this.#una + 1) >>> 0;
        this.#arm(() => this.#syn(flags));
    }

    #arm(again) {
        this.net.cancel(this.#timer);
        if (this.#tries >= RETRIES) return void this.#over("timeout");
        this.#timer = this.net.after(RETRY_MS * 2 ** this.#tries, () => {
            this.#tries += 1;
            again();
        });
    }

    send(data) {
        if (this.#finWanted || this.state === "closed") return;
        this.#out = concat(this.#out, utf8(data));
        this.#push();
    }

    end() {
        this.#finWanted = true;
        this.#push();
    }

    abort() {
        if (this.state === "closed") return;
        this.emit({ seq: this.#nxt, ack: this.#rcv, flags: RST | ACK });
        this.#over("reset");
    }

    /** Bytes written and not yet taken by the board. */
    get pending() {
        return this.#out.length;
    }

    #push() {
        if (this.state !== "open") return;
        for (;;) {
            const flying = (this.#nxt - this.#una) >>> 0;
            const n = Math.min(this.#mss, this.#out.length - flying, this.#window - flying);
            if (n <= 0) break;
            const data = this.#out.subarray(flying, flying + n);
            this.emit({ seq: this.#nxt, ack: this.#rcv, flags: ACK | PSH, data });
            this.#nxt = (this.#nxt + n) >>> 0;
        }
        if (this.#finWanted && !this.#finSent && (this.#nxt - this.#una) >>> 0 === this.#out.length) {
            this.emit({ seq: this.#nxt, ack: this.#rcv, flags: ACK | FIN });
            this.#nxt = (this.#nxt + 1) >>> 0;
            this.#finSent = true;
        }
        if (this.#nxt !== this.#una || this.#out.length) this.#arm(() => this.#again());
        else this.net.cancel(this.#timer);
    }

    #again() {
        if (this.state !== "open") return;
        this.#nxt = this.#una;
        this.#finSent = false;
        // A closed window is asked about with one byte.
        if (this.#window === 0 && this.#out.length) this.emit({ seq: this.#una, ack: this.#rcv, flags: ACK, data: this.#out.subarray(0, 1) });
        this.#push();
    }

    receive(s) {
        if (this.state === "closed") return;
        if (s.flags & RST) return void this.#over(this.state === "opening" ? "refused" : "reset");
        if (this.state === "opening") {
            if ((s.flags & (SYN | ACK)) !== (SYN | ACK)) return;
            this.#mss = Math.min(MSS, s.mss);
            this.#rcv = (s.seq + 1) >>> 0;
            this.#window = s.window;
            this.#una = this.#nxt;
            this.#opened();
            this.emit({ seq: this.#nxt, ack: this.#rcv, flags: ACK });
            this.onOpen();
            this.#push();
            return;
        }
        if (this.state === "accepting") {
            if (!(s.flags & ACK) || s.ack !== this.#nxt) return;
            this.#una = this.#nxt;
            this.#opened();
            this.#accepted(this);
        }
        if (s.flags & ACK) {
            this.#window = s.window;
            if (after(s.ack, this.#una)) {
                let n = (s.ack - this.#una) >>> 0;
                this.#tries = 0;
                this.#una = s.ack;
                if (after(this.#una, this.#nxt)) this.#nxt = this.#una;
                if (n > this.#out.length) {
                    n = this.#out.length;
                    if (this.#peerDone) return void this.#over();
                    // Our end is done; the board may take its time, but not for ever.
                    this.#finSent = true;
                    this.net.cancel(this.#timer);
                    this.#timer = this.net.after(60_000, () => this.#over());
                    this.#out = this.#out.subarray(n);
                    this.#take(s);
                    return;
                }
                this.#out = this.#out.subarray(n);
            }
        }
        this.#take(s);
        this.#push();
    }

    #opened() {
        this.state = "open";
        this.#tries = 0;
        this.net.cancel(this.#timer);
    }

    #take(s) {
        if (!s.data.length && !(s.flags & FIN)) return;
        const fresh = s.seq === this.#rcv;
        if (fresh) {
            this.#rcv = (this.#rcv + s.data.length + (s.flags & FIN ? 1 : 0)) >>> 0;
            if (s.flags & FIN) this.#peerDone = true;
        }
        this.emit({ seq: this.#nxt, ack: this.#rcv, flags: ACK });
        if (!fresh) return;
        if (s.data.length) this.onData(s.data.slice());
        if (s.flags & FIN) {
            if (this.#finSent && this.#una === this.#nxt) this.#over();
            else this.onEnd();
        }
    }

    #over(error) {
        if (this.state === "closed") return;
        this.state = "closed";
        this.net.cancel(this.#timer);
        this.onClose(error);
    }
}
